import { advanceCycleState, resetPrsForNewCycle, createInitialCycleState, returnCycle } from "../hooks/useCycleState";
import { CycleStateInput, ExerciseWeightInput } from "../types";

describe("advanceCycleState", () => {
  test("advances day within same week", () => {
    const state: CycleStateInput = { cycle_number: 1, week_number: 1, next_day: 1, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.next_day).toBe(2);
    expect(next.week_number).toBe(1);
    expect(next.cycle_number).toBe(1);
  });

  test("advances from day 3 to day 5 (skips 4)", () => {
    const state: CycleStateInput = { cycle_number: 1, week_number: 1, next_day: 3, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.next_day).toBe(5);
  });

  test("wraps from day 6 to day 1 of next week", () => {
    const state: CycleStateInput = { cycle_number: 1, week_number: 1, next_day: 6, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.next_day).toBe(1);
    expect(next.week_number).toBe(2);
    expect(next.cycle_number).toBe(1);
  });

  test("wraps from week 3 day 6 to new cycle", () => {
    const state: CycleStateInput = { cycle_number: 1, week_number: 3, next_day: 6, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.next_day).toBe(1);
    expect(next.week_number).toBe(1);
    expect(next.cycle_number).toBe(2);
    expect(next.is_deload).toBe(false);
  });

  test("cycle 5 wraps to cycle 6 which is deload", () => {
    const state: CycleStateInput = { cycle_number: 5, week_number: 3, next_day: 6, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.cycle_number).toBe(6);
    expect(next.is_deload).toBe(true);
  });

  test("cycle 11 wraps to cycle 12 which is deload", () => {
    const state: CycleStateInput = { cycle_number: 11, week_number: 3, next_day: 6, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.cycle_number).toBe(12);
    expect(next.is_deload).toBe(true);
  });

  test("cycle 3 is NOT deload", () => {
    const state: CycleStateInput = { cycle_number: 2, week_number: 3, next_day: 6, is_deload: false };
    const next = advanceCycleState(state);
    expect(next.cycle_number).toBe(3);
    expect(next.is_deload).toBe(false);
  });
});

describe("resetPrsForNewCycle", () => {
  test("cycle 1 sets pr to null", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: null, pr_status: null, fail_count: 0 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 1);
    expect(result.bench_4.pr).toBeNull();
    expect(result.bench_4.pr_status).toBeNull();
  });

  test("cycle 2+ sets pr to working + increment", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: null, pr_status: null, fail_count: 0 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 2);
    expect(result.bench_4.pr).toBe(140);
    expect(result.bench_4.pr_status).toBe("pending");
  });

  test("succeeded PR becomes new working weight", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: 140, pr_status: "succeeded", fail_count: 0 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 3);
    expect(result.bench_4.working).toBe(140);
    expect(result.bench_4.pr).toBe(145);
    expect(result.bench_4.pr_status).toBe("pending");
  });

  test("first failed PR keeps working weight, increments fail_count", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: 140, pr_status: "failed", fail_count: 0 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 3);
    expect(result.bench_4.working).toBe(135);
    expect(result.bench_4.pr).toBe(140);
    expect(result.bench_4.pr_status).toBe("pending");
    expect(result.bench_4.fail_count).toBe(1);
  });

  test("second consecutive failure drops weight by 10% and resets fail_count", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: 140, pr_status: "failed", fail_count: 1 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 4);
    expect(result.bench_4.working).toBe(122.5); // 135 * 0.9 = 121.5, rounded to nearest 2.5 = 122.5
    expect(result.bench_4.pr).toBe(127.5);
    expect(result.bench_4.pr_status).toBe("pending");
    expect(result.bench_4.fail_count).toBe(0);
  });

  test("succeeded PR resets fail_count", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: 140, pr_status: "succeeded", fail_count: 1 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 3);
    expect(result.bench_4.working).toBe(140);
    expect(result.bench_4.fail_count).toBe(0);
  });

  test("unresolved (skipped) pending PR carries forward without penalty", () => {
    // A compound skipped for a whole cycle stays "pending" — it was never
    // actually failed, so it must NOT increment fail_count or drop the weight.
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: 140, pr_status: "pending", fail_count: 0 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 3);
    expect(result.bench_4.working).toBe(135);
    expect(result.bench_4.pr).toBe(140);
    expect(result.bench_4.pr_status).toBe("pending");
    expect(result.bench_4.fail_count).toBe(0);
  });

  test("skipping twice does NOT trigger a deload weight drop", () => {
    // fail_count carried from a prior skip must not combine with a new skip to
    // cross the >=2 deload threshold the way two real failures would.
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: 140, pr_status: "pending", fail_count: 1 },
    };
    const result = resetPrsForNewCycle(weights, { bench_4: { increment: 5 } }, 4);
    expect(result.bench_4.working).toBe(135); // NOT reduced to 122.5
    expect(result.bench_4.fail_count).toBe(1); // carried, not incremented
  });

  test("defaults to 5lb increment when not configured", () => {
    const weights: Record<string, ExerciseWeightInput> = {
      bench_4: { exercise_key: "bench_4", working: 135, pr: null, pr_status: null, fail_count: 0 },
    };
    const result = resetPrsForNewCycle(weights, {}, 2);
    expect(result.bench_4.pr).toBe(140);
  });
});

describe("returning from a break", () => {
  const TODAY = new Date("2026-12-13T12:00:00Z");
  const saved: CycleStateInput = { cycle_number: 4, week_number: 2, next_day: 3, is_deload: false };

  test("3+ weeks away restarts the cycle at week 1, day 1", () => {
    expect(returnCycle(saved, ["2026-07-02", "2026-08-28"], TODAY))
      .toEqual({ cycle_number: 4, week_number: 1, next_day: 1, is_deload: false });
  });

  test("a deload cycle stays a deload cycle", () => {
    const deload = { ...saved, cycle_number: 6, is_deload: true };
    expect(returnCycle(deload, ["2026-08-28"], TODAY)).toMatchObject({ cycle_number: 6, is_deload: true, week_number: 1 });
  });

  test("a shorter gap, or no history, keeps the saved place", () => {
    expect(returnCycle(saved, ["2026-11-30"], TODAY)).toBe(saved);
    expect(returnCycle(saved, [], TODAY)).toBe(saved);
  });

  test("once the first session back is saved, the plan moves on normally", () => {
    expect(returnCycle(saved, ["2026-08-28", "2026-12-13"], TODAY)).toBe(saved);
  });
});

describe("dropping 10% after two missed cycles", () => {
  const fives = (raw: number) => Math.round(raw / 5) * 5;
  const failed = (key: string, working: number): Record<string, ExerciseWeightInput> => ({
    [key]: { exercise_key: key, working, pr: working + 5, pr_status: "failed", fail_count: 1 },
  });

  test("a barbell lift drops to a load the lifter can put on the bar", () => {
    // 135 less 10% is 121.5. The 2.5 grid gave 122.5, which needs 1.25 lb plates.
    const result = resetPrsForNewCycle(failed("bench_4", 135), { bench_4: { increment: 5 } }, 3, fives);
    expect(result.bench_4).toMatchObject({ working: 120, pr: 125, pr_status: "pending", fail_count: 0 });
  });

  test("weighted chin-ups do not use bar plates", () => {
    const result = resetPrsForNewCycle(failed("chinups_4", 25), {}, 3, () => 45);
    expect(result.chinups_4.working).toBe(22.5);
  });
});
