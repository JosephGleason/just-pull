(global as any).IS_REACT_ACT_ENVIRONMENT = true;

import React from "react";
import { act, create } from "react-test-renderer";
import type { useWorkout as useWorkoutType } from "../hooks/useWorkout";
import { ExerciseWeightInput, SetLog } from "../types";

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

const store = require("../lib/store");
const { weights$, cycle_state$, current_session$, increments$, workouts$ } = store;
const { useWorkout } = require("../hooks/useWorkout") as { useWorkout: typeof useWorkoutType };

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
    act(() => r.current.logSet(0, goodSet));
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
    act(() => r.current.finishWorkout());

    expect(Object.keys(workouts$.get())).toHaveLength(0);
    expect(cycle_state$.get().next_day).toBe(1); // unchanged
    expect(current_session$.get()).toBeNull(); // session cleared
  });

  test("finishing with at least one logged set DOES write a workout and advance", () => {
    const r = renderWorkout();
    act(() => r.current.startWorkout());
    act(() => r.current.logSet(0, goodSet));
    act(() => r.current.finishWorkout());

    expect(Object.keys(workouts$.get())).toHaveLength(1);
    expect(cycle_state$.get().next_day).toBe(2); // advanced
  });
});
