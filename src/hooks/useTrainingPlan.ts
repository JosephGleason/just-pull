import { useSelector } from "@legendapp/state/react";
import { cycle_state$, weights$ } from "../lib/store";
import { DAY_SEQUENCE } from "../program";
import type { CycleStateInput, ExerciseWeightInput } from "../types";

// The local store fills a row in place on first sign-in. Give React a new
// snapshot when it changes, even if there isn't any workout history yet.
export function useTrainingCycle(): CycleStateInput | null {
  return useSelector(() => {
    const cycle = cycle_state$.get() as CycleStateInput | undefined;
    if (!cycle || !DAY_SEQUENCE.includes(cycle.next_day) ||
        ![1, 2, 3].includes(cycle.week_number) || !(cycle.cycle_number > 0)) return null;
    return { ...cycle };
  });
}

export function useExerciseWeights(): Record<string, ExerciseWeightInput> {
  return useSelector(() => ({ ...weights$.get() }));
}
