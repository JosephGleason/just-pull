import { liftInsights, milestone, singleLoad } from "../liftInsights";
import { measures } from "../measures";
import type { ExerciseLog, WorkoutLogInput } from "../types";

function visit(cycle: number, weight: number, reps = 4, patch: Partial<ExerciseLog> = {}): WorkoutLogInput {
  return {
    id: String(cycle), day: 2, cycle, week: 1, date: `2026-11-0${cycle}`, completed_at: null,
    exercises: [{
      key: "bench_4", name: "Bench", type: "red", reps: 4,
      sets: Array.from({ length: 3 }, () => ({ weight, reps, is_pr: false, is_amrap: false })),
      ...patch,
    }],
  };
}

test("full-set progression, rep highs and milestones are independent", () => {
  const a = visit(1, 175);
  const b = visit(2, 185);
  const c = visit(2, 185, 6);
  c.exercises[0].sets.pop();
  const [result] = liftInsights([a, b, c]);
  expect(result.change).toBe(10);
  expect(result.best?.weight).toBe(185);
  expect(result.latestComplete).toBe(false);
  expect(result.repBests[0]).toMatchObject({ weight: 185, reps: 6, prior: 4 });
  expect(milestone(result, "lb", v => v)).toEqual({ weight: 185, next: 200, left: 15 });
  expect(milestone(result, "kg", measures("lb", "kg").display)).toEqual({ weight: 83.91, next: 90, left: 6.09 });
  expect(liftInsights([visit(1, 175), visit(1, 185)])[0]).toMatchObject({ change: 10, priorCycle: false });
});

test("the lowest successful set decides full-set weight and a missed, partial or lighter cycle cannot lift the trend", () => {
  const first = visit(1, 185);
  first.exercises[0].sets[1].weight = 155;
  const second = visit(2, 195, 3);
  const third = visit(3, 205, 7);
  third.exercises[0].sets.forEach(s => s.failed = true);
  const fourth = visit(4, 215);
  fourth.exercises[0].sets.pop();
  const result = liftInsights([first, second, third, fourth, visit(6, 200)])[0];
  expect(result.best?.weight).toBe(155);
  expect(result.cycles).toHaveLength(1);
  expect(result.repBests.map(r => r.weight)).toEqual([215, 200, 185, 155]);
  expect(result.deload).toBe(true);
  expect(result.change).toBeUndefined();
  expect(milestone(liftInsights([third])[0], "lb", v => v)).toBeUndefined();
});

test("steady requires consecutive cycles with comparable weights, reps and set counts", () => {
  const one = visit(1, 160);
  const two = visit(2, 160);
  const three = visit(3, 160);
  expect(liftInsights([one, two, three])[0].steady).toBe(3);
  expect(liftInsights([one, two, visit(3, 160, 5)])[0].steady).toBe(1);
  expect(liftInsights([one, two, visit(4, 160)])[0].steady).toBe(1);
  expect(liftInsights([one, two, visit(3, 160, 2)])[0].steady).toBe(0);
  expect(liftInsights([one, two, visit(3, 165)])[0].steady).toBe(1);
  expect(liftInsights([one, two, three, visit(3, 205, 2)])[0].steady).toBeLessThan(3);
});

test("reps, swaps, added weight and per-hand goals stay separate without altering the source", () => {
  const original = visit(1, 175);
  const high = visit(2, 95, 8, { reps: 8, key: "bench_8" });
  const db = visit(2, 70, 5, { key: "swap_db_bench_4", name: "Dumbbell Bench", replaces: "bench_4" });
  const data = [original, high, db];
  const untouched = JSON.stringify(data);
  expect(liftInsights(data)).toHaveLength(3);
  expect(liftInsights(data, "bench_4")[0].repBests).toHaveLength(1);
  const alt = liftInsights(data, "swap_db_bench_4")[0];
  expect(singleLoad(alt.lift, 70)).toBe(35);
  expect(milestone(alt, "lb", n => n)).toMatchObject({ weight: 35, next: 40, left: 5 });
  expect(JSON.stringify(data)).toBe(untouched);
  const chin = visit(3, 0, 4, { key: "chinups_4", name: "Chinups", planned_sets: 3 });
  expect(milestone(liftInsights([chin])[0], "lb", n => n)?.next).toBe(5);
  expect(liftInsights([])).toEqual([]);
});
