import React from "react";
import { act, create } from "react-test-renderer";
import { moveSlot, regularPlan } from "../dayPlan";
import { planWarmups } from "../warmups";
import { createPlateCalculator, defaultRack } from "../utils/plates";
import type { useWorkout as useWorkoutType } from "../hooks/useWorkout";
import { ExerciseWeightInput, SetLog } from "../types";

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("expo-crypto", () => ({ randomUUID: () => "test-uuid" }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: "medium" },
  NotificationFeedbackType: { Success: "success" },
}));
jest.mock("@legendapp/state", () => ({ batch: (fn: () => void) => fn() }));
jest.mock("../lib/auth", () => ({ auth$: { uid: { get: () => "test-uid" } } }));

// Stateful mock of the Legend-State observables.  Built INSIDE the factory so
// it is ready when the (hoisted) store import resolves.  Supports exactly the
// access patterns useWorkout uses: cell.get(), cell.set(v), cell[key].get(),
// cell[key].set(v), cell.data.set(v).
jest.mock("../lib/store", () => {
  function makeCell(initial: any) {
    const box = { value: initial };
    const node = (path: string[]): any =>
      new Proxy(function () {}, {
        get(_t, prop: string) {
          if (prop === "get") {
            return () => path.reduce((acc, k) => (acc == null ? acc : acc[k]), box.value);
          }
          if (prop === "set") {
            return (v: any) => {
              if (path.length === 0) {
                box.value = v;
                return;
              }
              const clone = Array.isArray(box.value) ? [...box.value] : { ...box.value };
              let cur: any = clone;
              for (let i = 0; i < path.length - 1; i++) {
                const k = path[i];
                cur[k] = cur[k] == null ? {} : { ...cur[k] };
                cur = cur[k];
              }
              cur[path[path.length - 1]] = v;
              box.value = clone;
            };
          }
          return node([...path, prop]);
        },
      });
    return node([]);
  }
  return {
    weights$: makeCell({}),
    cycle_state$: makeCell(null),
    current_session$: makeCell(undefined),
    increments$: makeCell({}),
    workouts$: makeCell({}),
  };
});

const store = jest.requireMock("../lib/store");
const { weights$, cycle_state$, current_session$, increments$, workouts$ } = store;
const { useWorkout } = jest.requireActual("../hooks/useWorkout") as { useWorkout: typeof useWorkoutType };

type WorkoutApi = ReturnType<typeof useWorkoutType>;

function renderWorkout() {
  const result = { current: undefined as unknown as WorkoutApi };
  function Container() {
    result.current = useWorkout();
    return null;
  }
  act(() => {
    create(React.createElement(Container));
  });
  return result;
}

function seed() {
  const weights: Record<string, ExerciseWeightInput> = {
    deadlift_4: { exercise_key: "deadlift_4", working: 225, pr: 235, pr_status: "pending", fail_count: 0 },
    chinups_8: { exercise_key: "chinups_8", working: 0, pr: 5, pr_status: "pending", fail_count: 0 },
    bb_rows_4: { exercise_key: "bb_rows_4", working: 135, pr: 140, pr_status: "pending", fail_count: 0 },
    curls_12: { exercise_key: "curls_12", working: 30, pr: null, pr_status: null, fail_count: 0 },
  };
  weights$.set(weights);
  cycle_state$.set({ id: "test-uid", cycle_number: 2, week_number: 1, next_day: 1, is_deload: false });
  current_session$.set(undefined);
  workouts$.set({});
  increments$.set({});
}

const prFailSet: SetLog = { weight: 235, reps: 1, is_pr: true, failed: true, is_amrap: false };
const goodSet: SetLog = { weight: 225, reps: 5, is_pr: false, failed: false, is_amrap: false };

describe("useWorkout failPr rollback", () => {
  beforeEach(seed);

  test("undo after a failed PR restores pr_status to pending", () => {
    const r = renderWorkout();
    act(() => r.current.startWorkout());
    act(() => {
      r.current.logSet(0, prFailSet);
      r.current.failPr("deadlift_4");
    });
    expect(weights$.deadlift_4.get().pr_status).toBe("failed");

    act(() => {
      r.current.undoLastSet();
    });
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
  });

  test("discard clears the session without advancing the cycle or writing a workout", () => {
    // Contract the active-screen Discard button relies on.
    const r = renderWorkout();
    act(() => r.current.startWorkout());
    act(() => { r.current.logSet(0, goodSet); });
    act(() => r.current.discardWorkout());

    expect(current_session$.get()).toBeNull();
    expect(cycle_state$.get().next_day).toBe(1); // unchanged
    expect(Object.keys(workouts$.get())).toHaveLength(0);
  });

  test("discard after a failed PR restores pre-session weights", () => {
    const r = renderWorkout();
    act(() => r.current.startWorkout());
    act(() => {
      r.current.logSet(0, prFailSet);
      r.current.failPr("deadlift_4");
    });
    act(() => r.current.discardWorkout());
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
  });
});

describe("useWorkout empty finish guard", () => {
  beforeEach(seed);

  test("finishing with zero logged sets does NOT advance the cycle or write a workout", () => {
    const r = renderWorkout();
    act(() => r.current.startWorkout());
    act(() => { r.current.finishWorkout(); });

    expect(Object.keys(workouts$.get())).toHaveLength(0);
    expect(cycle_state$.get().next_day).toBe(1); // unchanged
    expect(current_session$.get()).toBeNull(); // session cleared
  });

  test("finishing with at least one logged set DOES write a workout and advance", () => {
    const r = renderWorkout();
    act(() => r.current.startWorkout());
    act(() => { r.current.logSet(0, goodSet); });
    act(() => { r.current.finishWorkout(); });

    expect(Object.keys(workouts$.get())).toHaveLength(1);
    expect(cycle_state$.get().next_day).toBe(2); // advanced
  });
});

describe("logged set limits", () => {
  beforeEach(seed);

  test("stale taps, absent exercises and an extra set cannot change a completed lift", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    expect(r.logSet(0, goodSet, 0)).toBe(true);
    expect(r.logSet(0, goodSet, 0)).toBe(false);
    expect(r.logSet(10, goodSet)).toBe(false);
    for (let n = 1; n < 4; n++) expect(r.logSet(0, goodSet, n)).toBe(true);
    expect(r.logSet(0, goodSet)).toBe(false);
    expect(current_session$.get().data.exercises[0].sets).toHaveLength(4);
    expect(r.undoLastSet()).toBe(true);
    expect(current_session$.get().data.exercises[0].sets).toHaveLength(3);
  });

  test("a real failed attempt with zero reps counts and a blank success does not", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    expect(r.logSet(0, { ...goodSet, reps: 0 })).toBe(false);
    expect(r.logSet(0, { ...prFailSet, reps: 0 })).toBe(true);
    expect(current_session$.get().data.exercises[0].sets).toHaveLength(1);
  });
});

describe("protecting a record on early finish", () => {
  beforeEach(seed);

  test.each([
    [1, 235, "pending"],
    [4, 225, "pending"],
    [4, 235, "succeeded"],
  ] as const)("%i sets at %i leave the attempt %s", (count, weight, status) => {
    const r = renderWorkout().current;
    r.startWorkout();
    for (let i = 0; i < count; i++) {
      r.logSet(0, { ...goodSet, weight, reps: 4, is_pr: true });
    }
    r.finishWorkout();
    expect(weights$.deadlift_4.get().pr_status).toBe(status);
    const saved = workouts$.get()["test-uuid"].exercises[0].sets as SetLog[];
    expect(saved).toHaveLength(count);
    expect(saved.filter(set => set.is_pr)).toHaveLength(status === "succeeded" ? 1 : 0);
    expect(cycle_state$.get().next_day).toBe(2);
  });
});


describe("record attempts when a session is reopened", () => {
  beforeEach(seed);

  it("discard only removes a miss from this session and leaves other weights alone", () => {
    const r = renderWorkout().current;
    weights$.chinups_8.set({ ...weights$.chinups_8.get(), pr_status: "failed" });
    r.startWorkout();
    r.logSet(0, prFailSet);
    r.failPr("deadlift_4");
    const resumed = renderWorkout().current;
    resumed.discardWorkout();
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
    expect(weights$.chinups_8.get().pr_status).toBe("failed");
    expect(current_session$.get()).toBeNull();
    expect(workouts$.get()).toEqual({});
    expect(cycle_state$.get().next_day).toBe(1);
  });

  it("sealing a missed attempt preserves the actual failure without a record star", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, prFailSet);
    r.failPr("deadlift_4");
    renderWorkout().current.finishWorkout();
    const saved = workouts$.get()["test-uuid"].exercises[0].sets;
    expect(saved).toEqual([{ ...prFailSet, is_pr: false }]);
    expect(weights$.deadlift_4.get().pr_status).toBe("failed");
  });
});

describe("the receipt after saving", () => {
  beforeEach(seed);
  it("gives one receipt for a complete record and nothing for a duplicate finish", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    for (let n = 0; n < 4; n++) r.logSet(0, { ...goodSet, weight: 235, is_pr: true });
    const saved = r.finishWorkout();
    expect(saved?.wins).toHaveLength(1);
    expect(saved?.id).toBe("test-uuid");
    expect(r.finishWorkout()).toBeUndefined();
  });

  it("has no wins after undo or discard", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    for (let n = 0; n < 4; n++) r.logSet(0, { ...goodSet, weight: 235, is_pr: true });
    r.undoLastSet();
    expect(r.finishWorkout()?.wins).toEqual([]);
    r.startWorkout();
    r.discardWorkout();
    expect(r.finishWorkout()).toBeUndefined();
  });

  it("a new personal best below the pending goal never promotes the program weight", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    workouts$.set({ prior: { user_id: "test-uid", exercises: [
      { key: "deadlift_4", reps: 4, sets: [{ ...goodSet, weight: 220 }] },
    ] } });
    for (let n = 0; n < 4; n++) r.logSet(0, goodSet);
    expect(r.finishWorkout()?.wins[0]).toMatchObject({ kind: "best", previous: 220, weight: 225 });
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
    expect(workouts$.get()["test-uuid"].exercises[0].sets.filter((s: SetLog) => s.is_pr)).toHaveLength(1);
  });
});

describe("temporary exercise changes", () => {
  beforeEach(seed);
  const swap = { key: "swap_db_deadlift_4", weight: 100 };
  const set = { ...goodSet, is_pr: true, reps: 4, weight: 255 };

  it("rejects stale taps, resumes after a restart, keeps separate records and restores the plan", () => {
    const r = renderWorkout().current;
    const original = weights$.get();
    r.startWorkout();
    expect(r.swapExercise(0, "deadlift_4", swap)).toBe(true);
    expect(r.logSet(0, set, 0, "deadlift_4")).toBe(false);
    expect(r.swapExercise(0, "deadlift_4", swap)).toBe(false);
    expect(r.logSet(0, set, 0, swap.key)).toBe(true);
    const resumed = renderWorkout().current;
    expect(resumed.logSet(0, set, 1, swap.key)).toBe(true);
    expect(resumed.undoLastSet()).toBe(true);
    for (let i = 1; i < 4; i++) expect(resumed.logSet(0, set, i, swap.key)).toBe(true);
    expect(resumed.swapExercise(0, swap.key, { key: "deadlift_4" })).toBe(false);
    expect(resumed.logSet(0, set, 4, swap.key)).toBe(false);
    expect(resumed.finishWorkout()?.wins).toEqual([]);
    expect(weights$.get()).toEqual(original);
    const saved = workouts$.get()["test-uuid"].exercises[0];
    expect(saved.key).toBe(swap.key);
    expect(saved.replaces).toBe("deadlift_4");
    expect(saved.sets).toEqual(Array(4).fill({ ...set, is_pr: false }));
    expect(saved.startingWeight).toBeUndefined();
    expect(cycle_state$.get().next_day).toBe(2);
    cycle_state$.set({ ...cycle_state$.get(), next_day: 1, week_number: 2 });
    resumed.startWorkout();
    expect(current_session$.get().data.exercises[0]).toMatchObject({ key: "deadlift_4", sets: [] });
    expect(weights$.get()).toEqual(original);
  });

  it("preserves a logged original on early finish before a replacement has any sets", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, set);
    r.swapExercise(0, "deadlift_4", swap);
    expect(r.undoLastSet()).toBe(false);
    expect(renderWorkout().current.finishWorkout()?.wins).toEqual([]);
    const saved = workouts$.get()["test-uuid"].exercises;
    expect(saved[0]).toMatchObject({ key: "deadlift_4", sets: [{ ...set, is_pr: false }] });
    expect(JSON.stringify(saved)).not.toContain(swap.key);
    expect(weights$.get().deadlift_4.pr_status).toBe("pending");
  });

  it("rolls a failed original back on discard even after a swap, restart and logged substitute", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, prFailSet);
    r.failPr("deadlift_4");
    r.swapExercise(0, "deadlift_4", swap);
    r.logSet(0, set);
    renderWorkout().current.discardWorkout();
    expect(current_session$.get()).toBeNull();
    expect(workouts$.get()).toEqual({});
    expect(weights$.get().deadlift_4.pr_status).toBe("pending");
    expect(cycle_state$.get().next_day).toBe(1);
  });

  it("never changes the cycle for an empty swapped workout", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.swapExercise(0, "deadlift_4", swap);
    r.finishWorkout();
    expect(workouts$.get()).toEqual({});
    expect(cycle_state$.get().next_day).toBe(1);
  });

  it("awards only the substitute's own best, without a new program weight", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.swapExercise(0, "deadlift_4", swap);
    workouts$.set({ past: { user_id: "test-uid", exercises: [
      { ...current_session$.get().data.exercises[0], sets: [{ ...set, weight: 180 }] },
    ] } });
    for (let i = 0; i < 4; i++) r.logSet(0, set);
    const result = r.finishWorkout();
    expect(result?.wins[0]).toMatchObject({ key: swap.key, weight: 255, previous: 180, kind: "best" });
    expect(weights$.get()[swap.key]).toBeUndefined();
    expect(weights$.get().deadlift_4.pr_status).toBe("pending");
  });
});

describe("changing a logged set", () => {
  beforeEach(seed);

  const edit = (r: WorkoutApi, index: number, reps: number, weight: number, failed = false) => {
    const data = current_session$.get().data;
    const row = data.exercises[0];
    const lift = row.earlier?.[0] ?? row;
    return r.editLiveSet(data.started_at, 0, { key: lift.key, index, original: lift.sets[index], weight, reps, failed }, true);
  };

  it("changes the first set after a restart and gives credit for the full corrected lift", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, prFailSet);
    r.failPr("deadlift_4");
    for (let i = 0; i < 3; i++) r.logSet(0, { ...goodSet, weight: 235, reps: 5 + i });
    const again = renderWorkout().current;
    expect(edit(again, 0, 4, 235)).toBe(true);
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
    expect(again.finishWorkout()?.wins).toHaveLength(1);
    const ex = workouts$.get()["test-uuid"].exercises[0];
    expect(ex.sets.map((s: SetLog) => s.reps)).toEqual([4, 5, 6, 7]);
    expect(ex.sets.filter((s: SetLog) => s.is_pr)).toHaveLength(1);
    expect(ex.program_goal).toBe(235);
    expect(weights$.deadlift_4.get().pr_status).toBe("succeeded");
  });

  it("retroactive failure clears undo and rolls back on discard after a restart", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, { ...goodSet, is_pr: true, weight: 235 });
    r.logSet(0, { ...goodSet, is_pr: true, weight: 235 });
    expect(edit(r, 0, 0, 235, true)).toBe(true);
    expect(weights$.deadlift_4.get().pr_status).toBe("failed");
    expect(r.undoLastSet()).toBe(false);
    renderWorkout().current.discardWorkout();
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
  });

  it("corrects the original lift after a swap without changing the replacement", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, prFailSet);
    r.failPr("deadlift_4");
    r.swapExercise(0, "deadlift_4", { key: "swap_db_deadlift_4", weight: 135 });
    r.logSet(0, { ...goodSet, weight: 135 });
    expect(edit(r, 0, 4, 235)).toBe(true);
    expect(weights$.deadlift_4.get().pr_status).toBe("pending");
    expect(current_session$.get().data.exercises[0].sets[0].weight).toBe(135);
    expect(r.finishWorkout()?.wins).toEqual([]);
    const saved = workouts$.get()["test-uuid"].exercises;
    expect(saved[0].sets[0]).toMatchObject({ weight: 235, reps: 4, failed: false, is_pr: false });
    expect(saved[1].sets[0].weight).toBe(135);
  });

  it("rejects wrong workout, stale, negative, blank and invalid values", () => {
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, goodSet);
    const change = { key: "deadlift_4", index: 0, original: goodSet, reps: 6, weight: 205, failed: false };
    const { started_at } = current_session$.get().data;
    expect(r.editLiveSet("different", 0, change, true)).toBe(false);
    expect(r.editLiveSet(started_at, 8, change, true)).toBe(false);
    for (const invalid of [{ reps: -1 }, { reps: 0 }, { weight: -1 }, { weight: NaN }, { reps: 0.5 }]) {
      expect(r.editLiveSet(started_at, 0, { ...change, ...invalid }, true)).toBe(false);
    }
    expect(r.editLiveSet(started_at, 0, change, true)).toBe(true);
    expect(r.editLiveSet(started_at, 0, change, true)).toBe(false);
    expect(current_session$.get().data.exercises[0].sets[0].weight).toBe(205);
    r.discardWorkout();
    expect(r.editLiveSet(started_at, 0, change, true)).toBe(false);
    expect(current_session$.get()).toBeNull();
  });

  it("keeps a previous miss and an easier return plan separate from new attempts", () => {
    const r = renderWorkout().current;
    weights$.deadlift_4.set({ ...weights$.deadlift_4.get(), pr_status: "failed" });
    r.startWorkout();
    r.logSet(0, goodSet);
    expect(edit(r, 0, 5, 245)).toBe(true);
    expect(current_session$.get().data.exercises[0].sets[0].is_pr).toBe(false);
    expect(weights$.deadlift_4.get().pr_status).toBe("failed");
    r.discardWorkout();
    seed();
    r.startWorkout();
    r.logSet(0, goodSet);
    expect(r.editLiveSet(current_session$.get().data.started_at, 0,
      { key: "deadlift_4", index: 0, original: goodSet, weight: 250, reps: 4, failed: false }, false)).toBe(true);
    expect(current_session$.get().data.exercises[0].sets[0].is_pr).toBe(false);
  });
});

test("navigation saves with the set and a late timer change cannot recreate a finished session", () => {
  seed();
  const r = renderWorkout().current;
  r.startWorkout();
  const start = current_session$.get().data.started_at;
  const before = { index: 2, skipped: [1], review: false };
  expect(r.rememberPosition(start, before)).toBe(true);
  const later = { ...before, rest: { endAt: Date.now() + 60_000, totalDuration: 60 } };
  r.logSet(2, goodSet, 0, "bb_rows_4", undefined, later);
  expect(current_session$.get().data.position).toEqual(later);
  r.undoLastSet();
  expect(current_session$.get().data.position).toEqual(before);
  expect(r.rememberPosition("stale", later)).toBe(false);
  r.logSet(2, goodSet, 0, "bb_rows_4", undefined, later);
  r.finishWorkout();
  expect(r.rememberPosition(start, later)).toBe(false);
  expect(current_session$.get()).toBeNull();
  expect(JSON.stringify(workouts$.get())).not.toContain("endAt");
});

test("a resumed workout keeps its real start through upload and a History correction", () => {
  seed();
  const r = renderWorkout().current;
  r.startWorkout();
  const start = new Date(Date.now() - 2689000).toISOString();
  current_session$.data.set({ ...current_session$.get().data, started_at: start });
  r.logSet(0, goodSet);
  renderWorkout().current.finishWorkout();
  const { workoutSeconds } = jest.requireActual("../utils/date");
  const { editSavedSet } = jest.requireActual("../hooks/useWorkout");
  const row = () => workouts$.get()["test-uuid"];
  expect(row().created_at).toBeUndefined();
  expect(workoutSeconds(row())).toBe(2689);
  expect(editSavedSet(row().id, { key: "deadlift_4", index: 0, original: goodSet, weight: 210, reps: 4, failed: false })).toBe(true);
  expect(row().exercises[0].sets[0].weight).toBe(210);
  expect(workoutSeconds(row())).toBe(2689);
});

test("warm-up checks survive reopening, reject stale taps and never become working sets", () => {
  seed();
  const first = renderWorkout().current;
  first.startWorkout();
  const plan = planWarmups(235, 4, "lb", 45, createPlateCalculator(defaultRack("lb"), "lb"))!;
  const start = current_session$.get().data.started_at;
  expect(first.markWarmup(start, 0, "deadlift_4", plan, 0, 1)).toBe(true);
  expect(first.markWarmup(start, 0, "deadlift_4", plan, 0, 1)).toBe(false);
  const resumed = renderWorkout().current;
  expect(resumed.markWarmup(start, 0, "deadlift_4", plan, 1, 1)).toBe(true);
  expect(resumed.markWarmup(start, 0, "deadlift_4", plan, 2, -1)).toBe(true);
  expect(current_session$.get().data.exercises[0].sets).toHaveLength(0);
  expect(current_session$.get().data.warmups.deadlift_4.count).toBe(1);
  expect(resumed.markWarmup(start, 0, "squat_4", plan, 1, 1)).toBe(false);
  expect(resumed.markWarmup("2020-01-01", 0, "deadlift_4", plan, 1, 1)).toBe(false);
  resumed.logSet(0, goodSet);
  expect(resumed.markWarmup(start, 0, "deadlift_4", plan, 1, 1)).toBe(false);
  resumed.finishWorkout();
  const saved = workouts$.get()["test-uuid"];
  expect(saved.exercises[0].sets).toHaveLength(1);
  expect(saved.warmups).toBeUndefined();
});

test("an active superset owns the order, keeps a partner draft on undo and saves no planning metadata", () => {
  seed();
  const r = renderWorkout().current;
  const plan = moveSlot(regularPlan(cycle_state$.get(), "lb"), "bb_rows_4", -1);
  const pair = { first: "deadlift_4", second: "bb_rows_4", restEach: false };
  plan.pairs = [pair];
  plan.slots[0] = { key: pair.first, load: 230 };
  r.startWorkout(plan, "kg");
  expect(current_session$.get()).toBeUndefined();
  r.startWorkout(plan, "lb");
  const session = () => current_session$.get().data;
  const start = session().started_at;
  expect(session().exercises[1].key).toBe(pair.second);
  expect(r.changePairs("stale", [])).toBe(false);
  expect(r.changePairs(start, [pair, pair])).toBe(false);
  const next = { index: 1, review: false, skipped: [] };
  expect(r.logSet(0, goodSet, 0, pair.first, 235, next)).toBe(true);
  expect(session().pairs[0].waitingFor).toBe(pair.second);
  const draft = { key: pair.second, setIndex: 0, load: 130, reps: 6 };
  expect(r.rememberPosition(start, { ...next, draft })).toBe(true);
  expect(r.changePairs(start, session().pairs)).toBe(true);
  expect(r.undoLastSet()).toBe(true);
  expect(session().position).toMatchObject({ index: 0, otherDrafts: { 1: draft } });
  expect(session().pairs[0].waitingFor).toBeUndefined();
  expect(session().exercises[0].startingWeight).toBe(230);
  r.logSet(0, goodSet, 0, pair.first, 235, { ...next, draft });
  expect(renderWorkout().current.changePairs(start, [])).toBe(true);
  expect(session().position.draft).toEqual(draft);
  r.finishWorkout();
  expect(r.changePairs(start, [pair])).toBe(false);
  expect(JSON.stringify(workouts$.get())).not.toMatch(/startingWeight|waitingFor|pairs|otherDrafts|position/);
  expect(weights$.deadlift_4.get()).toMatchObject({ working: 225, pr: 235, pr_status: "pending" });
  expect(cycle_state$.get().next_day).toBe(2);
});

describe("the first workout back after a break", () => {
  const day = (ago: number) => {
    const d = new Date(Date.now() - ago * 86_400_000);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  };
  const last = (ago: number, extra = {}) => ({ old: {
    id: "old", user_id: "test-uid", date: day(ago), day: 2, week: 2, cycle: 2, completed_at: null, exercises: [], ...extra,
  } });
  beforeEach(() => {
    seed();
    cycle_state$.set({ id: "test-uid", cycle_number: 2, week_number: 2, next_day: 3, is_deload: false });
  });

  test("starts at week 1, day 1 and the plan carries on from there", () => {
    workouts$.set(last(107));
    const r = renderWorkout().current;
    r.startWorkout();
    expect(current_session$.get().data).toMatchObject({ cycle: 2, week: 1, day: 1 });
    expect(current_session$.get().data.exercises[0].key).toBe("deadlift_4");
    expect(cycle_state$.get()).toMatchObject({ id: "test-uid", cycle_number: 2, week_number: 1, next_day: 1 });
    r.logSet(0, goodSet);
    r.finishWorkout();
    expect(cycle_state$.get()).toMatchObject({ cycle_number: 2, week_number: 1, next_day: 2 });
  });

  test("a prepared plan for the restarted day is accepted", () => {
    workouts$.set(last(30));
    const restarted = { cycle_number: 2, week_number: 1 as const, next_day: 1 as const, is_deload: false };
    renderWorkout().current.startWorkout(regularPlan(restarted, "lb"), "lb");
    expect(current_session$.get().data).toMatchObject({ week: 1, day: 1 });
  });

  test("a normal gap keeps the saved week and day", () => {
    workouts$.set(last(3));
    renderWorkout().current.startWorkout();
    expect(current_session$.get().data).toMatchObject({ week: 2, day: 3 });
    expect(cycle_state$.get()).toMatchObject({ week_number: 2, next_day: 3 });
  });

  test("another account's or a deleted workout does not count as training", () => {
    workouts$.set({ ...last(3, { deleted: true }), theirs: { ...last(1).old, id: "theirs", user_id: "someone-else" },
      mine: { ...last(40).old, id: "mine" } });
    renderWorkout().current.startWorkout();
    expect(current_session$.get().data).toMatchObject({ week: 1, day: 1 });
  });
});

describe("a 10% drop at the end of a cycle", () => {
  test("uses the lifter's plates for barbell lifts", () => {
    seed();
    cycle_state$.set({ id: "test-uid", cycle_number: 2, week_number: 3, next_day: 6, is_deload: false });
    weights$.set({
      squat_8: { exercise_key: "squat_8", working: 135, pr: 145, pr_status: "failed", fail_count: 1 },
      ohp_4: { exercise_key: "ohp_4", working: 65, pr: 70, pr_status: "pending", fail_count: 0 },
    });
    const r = renderWorkout().current;
    r.startWorkout();
    r.logSet(0, { weight: 135, reps: 8, is_pr: false, failed: false, is_amrap: false });
    r.finishWorkout((raw: number) => Math.round(raw / 5) * 5);
    expect(cycle_state$.get()).toMatchObject({ cycle_number: 3, week_number: 1, next_day: 1 });
    expect(weights$.squat_8.get()).toMatchObject({ working: 120, pr: 125 });
  });
});
