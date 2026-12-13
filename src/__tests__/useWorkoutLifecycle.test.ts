import React from "react";
import { act, create } from "react-test-renderer";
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
