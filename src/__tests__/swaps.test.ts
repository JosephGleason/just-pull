import { getBest1RM } from "../hooks/useOneRepMax";
import { ALL_EXERCISE_KEYS, getProgramDay, movementKey, PROGRAM } from "../program";
import { workoutRecords } from "../records";
import { alternatives, changeMovement, earlierCount, scheduledName } from "../swaps";
import type { CurrentSessionData, SessionExercise, SetLog, WorkoutLogRow } from "../types";
import { weeklyReport } from "../weeklyReport";
import { getSetTargets, lastPerformances, nextUnfinished, recentSwaps, reviewExercises } from "../workoutProgress";

const bench = (): SessionExercise => ({ ...getProgramDay(2).exercises[0], sets: [] });
const session = (lift: SessionExercise): CurrentSessionData => ({
  day: 2, week: 1, cycle: 2, started_at: "", exercises: [lift],
});
const set = (weight: number): SetLog => ({ weight, reps: 4, is_amrap: false, is_pr: true });
const machine = { key: "swap_machine_press_4", weight: 120 };
const dumbbell = { key: "swap_db_bench_4", weight: 80 };
const weights = {
  bench_4: { exercise_key: "bench_4", working: 180, pr: 185, pr_status: "pending" as const, fail_count: 0 },
};

test("every programmed lift has distinct choices which preserve the day's prescription", () => {
  const keys = new Set<string>();
  const ids = new Map<string, string>();
  for (const day of PROGRAM) {
    const onDay = new Set<string>();
    for (const ex of day.exercises) {
      const original = { ...ex, sets: [] };
      const options = alternatives(original);
      expect(options.length).toBeGreaterThanOrEqual(2);
      for (const option of options) {
        expect(onDay.has(option.key)).toBe(false);
        onDay.add(option.key);
        expect(option.key).not.toBe(ex.key);
        expect(option.key).toMatch(/^swap_/);
        expect(ids.get(movementKey(option.key)) ?? option.name).toBe(option.name);
        ids.set(movementKey(option.key), option.name);
        const changed = changeMovement(original, { key: option.key, weight: 100 })!;
        expect(changed).toMatchObject({
          replaces: ex.key, key: option.key, name: option.name, type: ex.type, reps: ex.reps, sets: [],
        });
        expect(changeMovement(changed, { key: ex.key })).toEqual(original);
      }
      keys.add(ex.key);
    }
  }
  expect(keys).toEqual(new Set(ALL_EXERCISE_KEYS));
  expect(ids.size).toBe(26);
});

test("an unavailable swap, foreign program slot or missing starting weight cannot replace a lift", () => {
  for (const choice of [{ key: "chinups_4" }, { key: "bench_4" }, { key: machine.key },
    { ...machine, weight: -1 }, { ...machine, weight: NaN }, { key: "swap_leg_press_4", weight: 200 }]) {
    expect(changeMovement(bench(), choice)).toBeNull();
  }
});

test("repeated swaps carry only remaining work and resume each movement's own sets", () => {
  const original = { ...bench(), sets: [set(185)] };
  const first = changeMovement(original, machine)!;
  expect(earlierCount(first)).toBe(1);
  expect(getSetTargets(session(first), false)).toEqual([2]);
  expect(scheduledName(first)).toBe("Bench");
  expect(first.sets).toEqual([]);
  const second = changeMovement({ ...first, sets: [set(120)] }, dumbbell)!;
  expect(getSetTargets(session(second), false)).toEqual([1]);
  expect(earlierCount(second)).toBe(2);
  const restored = changeMovement(second, { key: "bench_4" })!;
  expect(restored.sets).toEqual(original.sets);
  expect(restored.startingWeight).toBeUndefined();
  expect(restored.earlier).toHaveLength(1);
  const machineAgain = changeMovement(restored, { key: machine.key })!;
  expect(machineAgain.sets).toEqual([set(120)]);
  expect(machineAgain.earlier).toEqual([original]);
  expect(original.sets).toEqual([set(185)]);
  expect(getSetTargets(session(machineAgain), true)).toEqual([0]);
  expect(nextUnfinished([machineAgain], [2], -1)).toBe(0);
});

test("mixed sets count once, cannot earn program or history records, and remain separately comparable", () => {
  const alt = changeMovement({ ...bench(), sets: [set(185)] }, machine)!;
  const mixed = { ...alt, sets: [set(220), set(220)] };
  const active = session(mixed);
  const next = { ...getProgramDay(2).exercises[1], sets: [] };
  active.exercises.push(next);
  const { completed, recordTargets, displayTargets, positions } =
    reviewExercises(active.exercises, getSetTargets(active, false), weights);
  expect(positions).toEqual([0, 0, 1]);
  expect(displayTargets).toEqual([1, 2, 3]);
  expect(recordTargets).toEqual([3, 3, 3]);
  expect(completed[0].sets[0].is_pr).toBe(false);
  expect(completed[1].sets.every(s => !s.is_pr)).toBe(true);
  expect(mixed.sets[0].is_pr).toBe(true);
  const row = { ...active, date: "2026-12-13", exercises: completed } as unknown as WorkoutLogRow;
  const older = { ...row, date: "2026-12-06", exercises: completed.map(ex => ({
    ...ex, sets: ex.sets.map(s => ({ ...s, weight: s.weight - 50 })),
  })) };
  expect(workoutRecords(completed, recordTargets, [older]).wins).toEqual([]);
  const report = weeklyReport([older, row], row.date);
  expect(report.current).toMatchObject({ sets: 3, reps: 12, volume: 2500, records: 0 });
  expect(report.strength.map(s => s.weight)).toEqual([185, 220]);
  expect(lastPerformances([row], machine.key)[0].sets).toHaveLength(2);
  expect(lastPerformances([row], "bench_4")[0].sets).toHaveLength(1);
  expect(getBest1RM({ row }, "bench_4")).toBeLessThan(getBest1RM({ row }, machine.key));
});

test("a full substitute can only better its own history and leaves a regular pending record alone", () => {
  const lift = changeMovement(bench(), machine)!;
  const full = { ...lift, sets: [set(230), set(230), set(230)] };
  const { completed, recordTargets } = reviewExercises([full], [3], weights);
  const prior = { ...session(bench()), date: "2026-12-01", exercises: [{ ...bench(), sets: [set(180)] }] } as unknown as WorkoutLogRow;
  expect(workoutRecords(completed, recordTargets, [prior]).wins).toEqual([]);
  const other = { ...prior, exercises: [{ ...lift, sets: [set(200)] }] };
  const result = workoutRecords(completed, recordTargets, [prior, other]);
  expect(result.wins).toEqual([expect.objectContaining({ key: machine.key, previous: 200, weight: 230 })]);
  expect(result.exercises[0].sets.filter(s => s.is_pr)).toHaveLength(1);
  expect(result.exercises[0]).not.toHaveProperty("startingWeight");
  expect(weights.bench_4.pr_status).toBe("pending");
});

test("substitute history shows the last three matching sessions and separates rep ranges", () => {
  const alt = changeMovement(bench(), machine)!;
  const history = [1, 2, 3, 4].map(day => ({
    date: `2026-12-0${day}`, exercises: [
      { ...bench(), sets: [set(185)] },
      { ...alt, sets: [set(100 + day)] },
      { ...alt, key: "swap_machine_press_8", reps: 8, replaces: "bench_8", sets: [set(80)] },
      { ...alt, key: "swap_db_bench_4", sets: [] },
    ],
  })) as unknown as WorkoutLogRow[];
  const groups = recentSwaps(history);
  expect(groups.map(group => group.lift.key)).toEqual([machine.key, "swap_machine_press_8"]);
  expect(groups[0].previous.map(row => row.sets[0].weight)).toEqual([104, 103, 102]);
  expect(groups[0].lift.sets).toEqual([]);
});
