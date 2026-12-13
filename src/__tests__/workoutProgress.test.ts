import { getProgramDay } from "../program";
import type { CurrentSessionData, SetLog, WorkoutLogRow } from "../types";
import { getSetTargets, lastPerformances, nextUnfinished } from "../workoutProgress";

const example: SetLog = { weight: 185, reps: 4, is_pr: false, is_amrap: false };

function session(counts: number[]): CurrentSessionData {
  const exercises = getProgramDay(2).exercises.map((exercise, i) => ({
    ...exercise,
    sets: Array(counts[i]).fill(example),
  }));
  return { day: 2, week: 1, cycle: 1, started_at: "", exercises };
}

describe("moving between stations", () => {
  it("reads targets for the actual week, including reduced weeks", () => {
    const workout = session([0, 0, 0, 0]);
    expect(getSetTargets(workout, false)).toEqual([3, 3, 3, 3]);
    expect(getSetTargets(workout, true)).toEqual([1, 1, 1, 1]);
    expect(getSetTargets({ ...workout, week: 3 }, false)).toEqual([5, 5, 5, 5]);
  });

  it("resumes at unfinished work and wraps around after the last station", () => {
    const workout = session([1, 3, 3, 2]);
    const targets = getSetTargets(workout, false);
    expect(nextUnfinished(workout.exercises, targets, -1)).toBe(0);
    expect(nextUnfinished(workout.exercises, targets, 0)).toBe(3);
    expect(nextUnfinished(workout.exercises, targets, 3)).toBe(0);
    expect(nextUnfinished(workout.exercises, targets, 3, new Set([0]))).toBe(-1);
  });

  it("does not reopen the lift being completed or one already over its target", () => {
    const workout = session([4, 3, 2, 3]);
    expect(nextUnfinished(workout.exercises, getSetTargets(workout, false), 2)).toBe(-1);
    expect(nextUnfinished([], [], -1)).toBe(-1);
  });

  it("compares matching rep days, preserves failures and ignores empty logs", () => {
    const rows = ["01", "02", "03", "04", "05", "06"].map((day) => ({
      date: "2026-06-" + day,
      exercises: [
        {
          key: day === "06" ? "bench_8" : "bench_4",
          sets: day === "05" ? [] : [{ ...example, failed: day === "04" }],
        },
      ],
    })) as WorkoutLogRow[];
    const history = lastPerformances(rows, "bench_4");
    expect(history.map((workout) => workout.date)).toEqual([
      "2026-06-04",
      "2026-06-03",
      "2026-06-02",
    ]);
    expect(history[0].sets[0].failed).toBe(true);
    expect(lastPerformances(rows, "squat_4")).toHaveLength(0);
  });
});
