import type { PlateCalculatorFn } from "../utils/plates";

export interface WarmupSet {
  weight: number;
  reps: number;
  label: string;
}

export function generateWarmupSets(
  workingWeight: number,
  barWeight: number,
  calculate?: PlateCalculatorFn
): WarmupSet[] {
  if (workingWeight <= barWeight) return [];

  const warmups: WarmupSet[] = [
    { weight: barWeight, reps: 5, label: "Empty bar" },
  ];

  // Gate each percentage set against the weight actually added last (starting
  // at the empty bar), not the previous *percentage variable*.  A skipped lower
  // percentage must not act as the comparison floor, or a heavier-labeled set
  // that still rounds at/below the bar could be pushed beneath the empty-bar
  // row (e.g. ww=50, bar=45 → [45, 35, 45]).  This guarantees a strictly
  // ascending list that never falls below the empty bar.
  let lastWeight = barWeight;
  const steps: { pct: number; reps: number; label: string }[] = [
    { pct: 0.5, reps: 5, label: "50%" },
    { pct: 0.7, reps: 3, label: "70%" },
    { pct: 0.85, reps: 2, label: "85%" },
  ];

  for (const step of steps) {
    const target = workingWeight * step.pct;
    let weight = Math.round(target / 5) * 5;
    if (calculate) {
      const plan = calculate(target);
      if (plan.available) weight = target;
      else {
        const { lower, higher } = plan;
        const useHigher = higher !== null && higher < workingWeight &&
          (lower === null || higher - target < target - lower);
        weight = useHigher ? higher : lower ?? barWeight;
      }
    }
    if (weight > lastWeight && weight < workingWeight) {
      warmups.push({ weight, reps: step.reps, label: step.label });
      lastWeight = weight;
    }
  }

  return warmups;
}
