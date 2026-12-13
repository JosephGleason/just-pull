import { countWarmups, planWarmups, plateChanges } from "../warmups";
import { createPlateCalculator, defaultRack, type PlateInfo } from "../utils/plates";

const lb = defaultRack("lb");
const calc = createPlateCalculator(lb, "lb");
const plates = (...weights: number[]): PlateInfo[] => weights.map(weight => ({ weight, color: "test" }));

test("the last transition keeps the 45 and exchanges 10 for 25 on each end", () => {
  const plan = planWarmups(185, 4, "lb", 45, calc)!;
  expect(plan.total).toBe(4);
  expect(plan.steps.map(s => s.weight)).toEqual([45, 90, 130, 155, 185]);
  const end = plan.steps[plan.total];
  expect(end.reps).toBe(4);
  expect(end.changes.keep.map(p => p.weight)).toEqual([45]);
  expect(end.changes.remove.map(p => p.weight)).toEqual([10]);
  expect(end.changes.add.map(p => p.weight)).toEqual([25]);
  expect(plateChanges(plates(45, 10, 5), plates(45, 25, 5))).toEqual({
    keep: plates(45), remove: plates(5, 10), add: plates(25, 5),
  });
});

test("different bar, plate arrangement, target or units cannot inherit checkmarks", () => {
  const plan = planWarmups(185, 4, "lb", 45, calc)!;
  const saved = { plan: plan.id, count: 2 };
  expect(countWarmups(plan, saved)).toBe(2);
  const no35 = { ...lb, plates: lb.plates.filter(p => p.weight !== 35) };
  for (const other of [
    planWarmups(190, 4, "lb", 45, calc)!,
    planWarmups(185, 4, "kg", 45, calc)!,
    planWarmups(185, 4, "lb", 45, createPlateCalculator(no35, "lb"))!,
  ]) expect(countWarmups(other, saved)).toBe(0);
  for (const count of [-1, 2.2, NaN, 100]) expect(countWarmups(plan, { ...saved, count })).toBe(0);
  expect(planWarmups(45, 4, "lb", 45, calc)).toBeNull();
  expect(planWarmups(187.5, 4, "lb", 45, calc)!.steps.at(-1)?.available).toBe(false);
});

test("following the instructions reproduces every suggested load on both racks", () => {
  for (const units of ["lb", "kg"] as const) {
    const rack = defaultRack(units);
    const calculate = createPlateCalculator(rack, units);
    for (const target of [50, 60, 80, 110, 135, 155, 185, 205, 230, 315, 425]) {
      const plan = planWarmups(target, 4, units, rack.bar, calculate)!;
      const stack: number[] = [];
      for (const step of plan.steps) {
        if (!step.available) continue;
        for (const piece of step.changes.remove) expect(stack.pop()).toBe(piece.weight);
        stack.push(...step.changes.add.map(p => p.weight));
        expect(rack.bar + 2 * stack.reduce((a,b) => a+b, 0)).toBe(step.weight);
      }
    }
  }
});
