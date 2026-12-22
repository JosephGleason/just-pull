import { CycleStateInput, TrainingDay, WeekNumber, ExerciseWeightInput } from "../types";
import { DAY_SEQUENCE, COMPOUND_KEYS, barbellKey } from "../program";
import { computeLayoffReturn, type LoadFit } from "../layoffReturn";

// The first session back after 3+ weeks off begins the cycle's set build-up
// again: week 1, day 1 of the same cycle. Targets and the deload flag stay.
// Like the weight easing, it comes from workout dates alone, so it ends by
// itself once that session is saved.
export function restartCycle(saved: CycleStateInput): CycleStateInput {
  return { ...saved, week_number: 1, next_day: DAY_SEQUENCE[0] };
}

export function returnCycle(saved: CycleStateInput, workoutDates: string[], today: Date): CycleStateInput {
  return computeLayoffReturn(workoutDates, today).restart ? restartCycle(saved) : saved;
}

export function advanceCycleState(current: CycleStateInput): CycleStateInput {
  const dayIndex = DAY_SEQUENCE.indexOf(current.next_day);
  const nextDayIndex = dayIndex + 1;

  if (nextDayIndex < DAY_SEQUENCE.length) {
    return { ...current, next_day: DAY_SEQUENCE[nextDayIndex] };
  }

  const nextWeek = current.week_number + 1;
  if (nextWeek <= 3) {
    return {
      ...current,
      week_number: nextWeek as WeekNumber,
      next_day: DAY_SEQUENCE[0],
    };
  }

  const nextCycle = current.cycle_number + 1;
  return {
    cycle_number: nextCycle,
    week_number: 1,
    next_day: DAY_SEQUENCE[0],
    is_deload: nextCycle % 6 === 0,
  };
}

export function resetPrsForNewCycle(
  weights: Record<string, ExerciseWeightInput>,
  increments: Record<string, { increment: number }>,
  cycle_number: number,
  // Makes the 10% drop a load the lifter's bar and plates can make.
  fit?: LoadFit
): Record<string, ExerciseWeightInput> {
  const updated = { ...weights };
  for (const key of COMPOUND_KEYS) {
    if (!updated[key]) continue;
    const w = updated[key];

    if (cycle_number === 1) {
      updated[key] = { exercise_key: key, working: w.working, pr: null, pr_status: null, fail_count: 0 };
    } else if (w.pr_status === "succeeded") {
      updated[key] = {
        exercise_key: key,
        working: w.pr!,
        pr: w.pr! + (increments[key]?.increment ?? 5),
        pr_status: "pending",
        fail_count: 0,
      };
    } else if (w.pr_status === "failed") {
      const newFailCount = (w.fail_count ?? 0) + 1;
      if (newFailCount >= 2) {
        const lower = w.working * 0.9;
        const fitted = barbellKey(key) ? fit?.(lower) : null;
        const reduced = fitted == null ? Math.round(lower / 2.5) * 2.5 : Math.min(w.working, fitted);
        updated[key] = {
          exercise_key: key,
          working: reduced,
          pr: reduced + (increments[key]?.increment ?? 5),
          pr_status: "pending",
          fail_count: 0,
        };
      } else {
        updated[key] = {
          exercise_key: key,
          working: w.working,
          pr: w.working + (increments[key]?.increment ?? 5),
          pr_status: "pending",
          fail_count: newFailCount,
        };
      }
    } else {
      // pr_status is "pending" or null: the lift was never resolved this cycle
      // (skipped / never given a PR-flagged set).  It was NOT failed, so carry
      // the attempt forward unchanged — do not increment fail_count or drop the
      // working weight.  Preserve the existing PR target (or seed one if absent
      // so finishWorkout's `pr !== null` guard still holds).
      updated[key] = {
        exercise_key: key,
        working: w.working,
        pr: w.pr ?? w.working + (increments[key]?.increment ?? 5),
        pr_status: "pending",
        fail_count: w.fail_count ?? 0,
      };
    }
  }
  return updated;
}

export function createInitialCycleState(): CycleStateInput {
  return {
    cycle_number: 1,
    week_number: 1,
    next_day: 1,
    is_deload: false,
  };
}
