import { measures, volume } from "../measures";
import { getProgramDay } from "../program";
import { liftTarget, upcomingTargets } from "../targets";
import { completedExercises } from "../workoutProgress";
import type { ExerciseLog, SessionExercise, WorkoutLogInput } from "../types";
import { createGymStore } from "../gym";

const bench = getProgramDay(2).exercises[0];
const cycle = { cycle_number: 2, week_number: 1, next_day: 2, is_deload: false } as const;
const weights = { bench_4: { exercise_key: "bench_4", working: 180, pr: 185, pr_status: "pending", fail_count: 0 } } as const;
const lift: ExerciseLog = { ...bench, sets: Array.from({ length: 3 }, () =>
  ({ reps: 4, weight: 180, is_pr: false, is_amrap: false })) };
const prior: WorkoutLogInput = { id: "1", day: 2, week: 1, cycle: 1, date: "2026-12-12", completed_at: null, exercises: [lift] };

test("weights, added weights and height convert in both directions without drift", () => {
  const metric = measures("lb", "kg");
  const imperial = measures("kg", "lb");
  expect(metric.display(185)).toBe(83.91);
  expect(imperial.display(100)).toBe(220.46);
  expect(metric.height.display(70)).toBe(177.8);
  expect(imperial.height.display(177.8)).toBe(70);
  expect(metric.height.store(178)).toBeCloseTo(70.07874, 5);
  expect(metric.store(83.91, 185)).toBe(185);
  for (const format of [metric, imperial, measures("kg"), measures("lb")]) {
    for (const n of [0, 1.25, 2.5, 12.75, 43.21, 185, 282.5]) {
      let raw = format.store(n);
      for (let i = 0; i < 200; i++) raw = format.store(format.display(raw), raw);
      expect(format.display(raw)).toBe(n);
      expect(raw).toBe(format.store(n));
    }
  }
});

test("a loaded, swapped and returned lift and old workouts display without changing stored sets", () => {
  const format = measures("lb", "kg");
  const slot: SessionExercise = { ...lift, key: "swap_machine_press_4", startingWeight: 135, earlier: [lift] };
  const before = JSON.stringify({ slot, prior });
  const converted = format.slot(slot);
  expect(converted.startingWeight).toBe(61.23);
  expect(converted.earlier?.[0].sets[0].weight).toBe(81.65);
  expect(converted.sets[1].weight).toBe(81.65);
  expect(format.history([prior])[0].exercises[0].sets[0].weight).toBe(81.65);
  expect(JSON.stringify({ slot, prior })).toBe(before);
});

test("a rounded target still qualifies, with future increases and return calculations in the plan unit", () => {
  const plan = { cycle, weights, units: "kg", base: "lb", history: [prior], factor: 1 } as const;
  const target = liftTarget(bench, { ...plan, history: [prior] });
  expect(target).toMatchObject({ weight: 83.91, cue: "+2.27 kg" });
  expect(liftTarget(bench, { ...plan, history: [prior], factor: 0.8 }).weight).toBe(66.90);
  const format = measures("lb", "kg");
  const weight = format.store(target.weight!, weights.bench_4.pr);
  const completed = completedExercises([{ ...lift, sets: lift.sets.map(set => ({ ...set, is_pr: true, weight })) }], [3], weights);
  expect(completed[0].sets.filter(s => s.is_pr)).toHaveLength(1);
  const days = upcomingTargets({
    ...plan, history: [prior], cycle: { ...cycle, next_day: 6, week_number: 3 },
    weights: { bench_4: { ...weights.bench_4, pr_status: "succeeded" } },
  }, { bench_4: { exercise_key: "bench_4", increment: 5 } });
  expect(days[2].lifts[0].weight).toBe(86.18);
});

test("an account's chosen display survives reopening and keeps two independent racks", async () => {
  const a = createGymStore("units-a");
  await a.load();
  await a.saveRack("lb", { bar: 35, plates: [] });
  await a.saveUnits("kg");
  const next = createGymStore("units-a");
  await next.load();
  const b = createGymStore("units-b");
  await b.load();
  expect(next.getSnapshot().gym).toMatchObject({ units: "kg", racks: { lb: { bar: 35 }, kg: { bar: 20 } } });
  expect(b.getSnapshot().gym.units).toBeUndefined();
});


test("round once after totaling the actual volume, including a set corrected to five reps", () => {
  const kg = measures("lb", "kg");
  const ex = { ...lift, sets: [{ ...lift.sets[0], weight: 185 }] };
  expect(kg.display(volume([ex]))).toBe(335.66);
  ex.sets[0].reps = 5;
  expect(kg.display(volume([ex]))).toBe(419.57);
});
