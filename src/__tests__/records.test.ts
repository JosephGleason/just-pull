import { recordCount, workoutRecords } from "../records";
import type { ExerciseLog, WorkoutLogInput } from "../types";

function bench(weights: number[], pr = false): ExerciseLog {
  return {
    name: "Bench", key: "bench_4", reps: 4, type: "red",
    sets: weights.map(weight => ({ weight, reps: 4, is_pr: pr, is_amrap: false })),
  };
}
function row(lift: ExerciseLog): WorkoutLogInput {
  return { id: "a", day: 2, week: 1, cycle: 1, date: "2026-12-01", completed_at: null, exercises: [lift] };
}

describe("personal bests", () => {
  const previous = [row(bench([90, 100, 95])), row(bench([95, 95, 95]))];

  it("requires a real baseline for ordinary sets and ignores ties", () => {
    const lift = bench([100, 100, 100]);
    expect(workoutRecords([lift], [3], []).wins).toEqual([]);
    expect(workoutRecords([lift], [3], previous).wins).toEqual([]);
    expect(workoutRecords([lift], [3], [row({ ...bench([85]), key: "bench_8", reps: 8 })]).wins).toEqual([]);
  });

  it("uses the load hit on all sets against the best clean earlier set", () => {
    const lift = bench([110, 105, 105]);
    const missed = bench([120]);
    missed.sets[0].failed = true;
    const result = workoutRecords([lift], [3], [...previous, row(missed)]);
    expect(result.wins[0]).toMatchObject({ kind: "best", previous: 100, weight: 105, reps: 4, sets: 3 });
    expect(result.exercises[0].sets.map(s => s.is_pr)).toEqual([false, false, true]);
    expect(lift.sets.some(s => s.is_pr)).toBe(false);
  });

  it("never awards failed, incomplete or accessory work", () => {
    const failed = bench([105, 105, 105]);
    failed.sets[0].failed = true;
    const short = bench([105, 105, 105]);
    short.sets[2].reps = 3;
    for (const lift of [bench([105]), failed, short, { ...bench([105, 105, 105]), type: "black" as const }]) {
      expect(workoutRecords([lift], [3], previous).wins).toEqual([]);
    }
  });

  it("distinguishes completing a lower cycle target from beating a personal best", () => {
    const result = workoutRecords([bench([95, 95, 95], true)], [3], previous);
    expect(result.wins[0].kind).toBe("program");
    expect(recordCount(row(result.exercises[0]))).toBe(0);
  });

  it("counts earlier multi-star logs once per lift", () => {
    expect(recordCount(row(bench([110, 110, 110], true)))).toBe(1);
    const failed = bench([100], true);
    failed.sets[0].failed = true;
    expect(recordCount(row(failed))).toBe(0);
  });
});
