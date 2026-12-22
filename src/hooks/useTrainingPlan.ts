import { useMemo } from "react";
import { useSelector } from "@legendapp/state/react";
import { computeLayoffReturn } from "../layoffReturn";
import { cycle_state$, current_session$, weights$ } from "../lib/store";
import { DAY_SEQUENCE } from "../program";
import type { CycleStateInput, ExerciseWeightInput } from "../types";
import { toDate } from "../utils/date";
import { restartCycle } from "./useCycleState";
import { useToday, useWorkoutHistory } from "./useWorkoutHistory";

// The next workout is the first one back after 3+ weeks off. A workout
// already under way keeps the day it began with.
export function useReturning(): boolean {
  const active = useSelector(() => !!current_session$.data.get());
  const history = useWorkoutHistory();
  const today = useToday();
  return useMemo(() => !active && computeLayoffReturn(history.map(w => w.date), toDate(today)).restart,
    [active, history, today]);
}

// The local store fills a row in place on first sign-in. Give React a new
// snapshot when it changes, even if there isn't any workout history yet.
// Before the first workout back from a long break this is week 1, day 1.
// startWorkout saves that when the workout begins.
export function useTrainingCycle(): CycleStateInput | null {
  const saved = useSelector(() => {
    const cycle = cycle_state$.get() as CycleStateInput | undefined;
    if (!cycle || !DAY_SEQUENCE.includes(cycle.next_day) ||
        ![1, 2, 3].includes(cycle.week_number) || !(cycle.cycle_number > 0)) return null;
    return { ...cycle };
  });
  const returning = useReturning();
  return saved && returning ? restartCycle(saved) : saved;
}

export function useExerciseWeights(): Record<string, ExerciseWeightInput> {
  return useSelector(() => ({ ...weights$.get() }));
}
