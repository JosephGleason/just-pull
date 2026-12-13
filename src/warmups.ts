import { generateWarmupSets } from "./hooks/useWarmup";
import type { Units, WarmupProgress } from "./types";
import type { PlateCalculatorFn, PlateInfo } from "./utils/plates";

// Think from the collar in. A smaller plate can stay only if the plates
// underneath it also stay. Take plates off in reverse loading order.
export function plateChanges(before: PlateInfo[], after: PlateInfo[]) {
  let kept = 0;
  while (kept < before.length && kept < after.length &&
      before[kept].weight === after[kept].weight) kept++;
  return {
    keep: before.slice(0, kept),
    remove: before.slice(kept).reverse(),
    add: after.slice(kept),
  };
}

export function planWarmups(load: number, reps: number, units: Units, bar: number, calculate: PlateCalculatorFn) {
  const warmups = generateWarmupSets(load, bar, calculate);
  if (!warmups.length) return null;
  const list = [...warmups, { weight: load, reps, label: "First work set" }];
  let previous: PlateInfo[] = [];
  const steps = list.map(set => {
    const { plates, available } = calculate(set.weight);
    const changes = plateChanges(previous, plates);
    previous = plates;
    return { ...set, plates, available, changes };
  });
  // The same target can require different steps at a different gym. Never
  // apply a tick to a different load, rack configuration or unit system.
  const id = JSON.stringify([units, ...steps.map(s =>
    [s.weight, s.available, ...s.plates.map(p => p.weight)])]);
  return { id, steps, total: warmups.length };
}

export type WarmupPlan = NonNullable<ReturnType<typeof planWarmups>>;

export function countWarmups(plan: WarmupPlan, progress?: WarmupProgress) {
  return progress && progress.plan === plan.id && Number.isInteger(progress.count) &&
    progress.count >= 0 && progress.count <= plan.total ? progress.count : 0;
}
