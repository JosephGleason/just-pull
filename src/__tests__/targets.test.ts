import { ALL_EXERCISE_KEYS, getProgramDay } from "../program";
import { getTargetWeight, liftTarget, upcomingTargets } from "../targets";
import type { CycleStateInput, ExerciseWeightInput, WorkoutLogInput } from "../types";

const cycle: CycleStateInput = { cycle_number: 2, week_number: 2, next_day: 2, is_deload: false };
const bench = getProgramDay(2).exercises[0];
const curls = getProgramDay(1).exercises[3];
const weights: Record<string, ExerciseWeightInput> = {
  bench_4: { exercise_key: "bench_4", working: 100, pr_status: "succeeded", pr: 105, fail_count: 0 },
  curls_12: { exercise_key: "curls_12", working: 20, pr_status: null, pr: null, fail_count: 0 },
  chinups_8: { exercise_key: "chinups_8", working: 0, pr_status: null, pr: null, fail_count: 0 },
};
function workout(reps = [4, 4, 4], lift = bench, weight = 105): WorkoutLogInput {
  return {
    id: "last", date: "2026-12-03", cycle: 2, week: 1, day: lift === curls ? 1 : 2, completed_at: null,
    exercises: [{ ...lift, sets: reps.map(n => ({
      weight, reps: n, is_pr: false, is_amrap: lift.type === "black",
    })) }],
  };
}
const plan = { cycle, weights, units: "lb" as const, history: [workout()], factor: 1 };

describe("next appearance of a lift", () => {
  it("progresses the set count within a cycle, keeping the programmed weight", () => {
    expect(liftTarget(bench, plan)).toMatchObject({ sets: 4, weight: 105, cue: "+1 set" });
  });

  it("refuses to use a different rep range or a skipped entry as the last workout", () => {
    const other = workout([8, 8, 8], getProgramDay(5).exercises[1], 60);
    const history = [workout(), other, workout([])];
    expect(liftTarget(bench, { ...plan, history }).cue).toBe("+1 set");
    expect(liftTarget(bench, { ...plan, history: [other] }).cue).toBe("Starting weight");
  });

  it("respects a configured increment across cycles without changing the live program", () => {
    const lastDay: CycleStateInput = { ...cycle, next_day: 6, week_number: 3 };
    const original = JSON.stringify({ weights, lastDay, plan });
    const days = upcomingTargets({ ...plan, cycle: lastDay, units: "kg" }, {
      bench_4: { exercise_key: "bench_4", increment: 2.5 },
    });
    expect(days.map(day => day.cycle.next_day)).toEqual([6, 1, 2, 3, 5]);
    expect(days[2].lifts[0]).toMatchObject({ weight: 107.5, sets: 3, cue: "+2.5 kg" });
    expect(days.flatMap(day => day.lifts.map(l => l.exercise.key)).sort()).toEqual([...ALL_EXERCISE_KEYS].sort());
    expect(JSON.stringify({ weights, lastDay, plan })).toEqual(original);
  });

  it("follows a failed cycle attempt back to working weight", () => {
    const failed = { ...weights.bench_4, pr_status: "failed" as const };
    expect(liftTarget(bench, { ...plan, weights: { bench_4: failed } }))
      .toMatchObject({ weight: 100, cue: "Working weight" });
  });

  it("does not describe incomplete or missed work as completed", () => {
    const failed = workout();
    failed.exercises[0].sets[0].failed = true;
    for (const row of [failed, workout([4, 4, 2]), workout([4, 4])]) {
      const target = liftTarget(bench, { ...plan, history: [row] });
      expect(target.cue).toBe("Finish all sets");
      expect(target.reason).toContain("2 of 3");
    }
  });

  it("honors the return ramp and the reduced number of sets independently", () => {
    const lighter = { ...cycle, is_deload: true, cycle_number: 6 };
    expect(liftTarget(bench, { ...plan, cycle: lighter }))
      .toMatchObject({ sets: 2, weight: 105, cue: "Lighter week" });
    expect(liftTarget(bench, { ...plan, cycle: lighter, factor: 0.8 }))
      .toMatchObject({ sets: 2, weight: 85, cue: "Easing back" });
  });

  it("can progress reps on the same accessory without inventing a new load", () => {
    const history = [workout([12, 13, 12], curls, 20)];
    const target = liftTarget(curls, { ...plan, history, cycle: { ...cycle, week_number: 1, next_day: 6 } });
    expect(target).toMatchObject({ weight: 20, sets: 3, cue: "+1 rep total" });
    expect(target.reason).toContain("38 total");
  });

  it("shows a real zero on chinups, and avoids inventing a weight for an unset lift", () => {
    expect(liftTarget(getProgramDay(1).exercises[1], plan).weight).toBe(0);
    expect(liftTarget(getProgramDay(1).exercises[0], plan).weight).toBeNull();
  });
});

describe("easing back with real plates", () => {
  const fives = (raw: number) => Math.round(raw / 5) * 5;
  const first: CycleStateInput = { cycle_number: 1, week_number: 1, next_day: 3, is_deload: false };
  const row = (key: string, working: number): ExerciseWeightInput =>
    ({ exercise_key: key, working, pr: null, pr_status: null, fail_count: 0 });
  const eased = {
    squat_4: row("squat_4", 135), curls_12: row("curls_12", 25), chinups_4: row("chinups_4", 25),
  };

  it("gives a barbell lift a weight the lifter can load", () => {
    expect(getTargetWeight("squat_4", eased, first, 0.73)).toBe(97.5);
    expect(getTargetWeight("squat_4", eased, first, 0.73, fives)).toBe(100);
  });

  it("leaves dumbbell work and weighted chin-ups off the bar's plates", () => {
    expect(getTargetWeight("curls_12", eased, first, 0.73, fives)).toBe(17.5);
    expect(getTargetWeight("chinups_4", eased, first, 0.73, fives)).toBe(17.5);
  });

  it("shows the loadable weight on the plan and in the look-ahead", () => {
    const squat = getProgramDay(3).exercises[0];
    const returning = { cycle: first, weights: eased, units: "lb" as const, history: [], factor: 0.73, fit: fives };
    expect(liftTarget(squat, returning)).toMatchObject({ weight: 100, cue: "Easing back" });
    expect(upcomingTargets(returning, {})[0].lifts[0]).toMatchObject({ weight: 100 });
  });
});
