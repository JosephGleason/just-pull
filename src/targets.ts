import { measures } from "./measures";
import { applyLayoffFactor, type LoadFit } from "./layoffReturn";
import { barbellKey, DAY_SEQUENCE, getProgramDay, getSetsForWeek } from "./program";
import { advanceCycleState, resetPrsForNewCycle } from "./hooks/useCycleState";
import type {
  CycleStateInput, ExerciseWeightInput, IncrementInput, ProgramExercise, Units, WorkoutLogInput,
} from "./types";

export function getTargetWeight(
  exerciseKey: string,
  weights: Record<string, ExerciseWeightInput>,
  cycleState: CycleStateInput,
  // Temporary multiplier from a return-from-layoff ramp (1 = no reduction).
  // Reduces the *displayed/target* load only — never mutates stored weights.
  layoffFactor: number = 1,
  // Keeps an eased barbell weight on a load the lifter's plates can make.
  fit?: LoadFit
): number {
  const w = weights[exerciseKey];
  if (!w) return 0;

  const base = baseTargetWeight(w, cycleState);
  return applyLayoffFactor(base, layoffFactor, barbellKey(exerciseKey) ? fit : undefined);
}

function baseTargetWeight(
  w: ExerciseWeightInput,
  cycleState: CycleStateInput
): number {
  // Black exercises (no PR tracking) — always return working weight
  if (w.pr_status === null) return w.working;

  // Cycle 1 — always use working weight (PRs not yet set)
  if (cycleState.cycle_number <= 1) return w.working;

  // Cycle 2+: use PR weight if pending or succeeded, working weight otherwise
  if ((w.pr_status === "pending" || w.pr_status === "succeeded") && w.pr !== null) {
    return w.pr;
  }

  return w.working;
}

export type LiftTarget = {
  exercise: ProgramExercise;
  sets: number;
  weight: number | null;
  cue: string;
  reason: string;
};

export type TrainingTargets = { cycle: CycleStateInput; lifts: LiftTarget[] };

type Plan = {
  cycle: CycleStateInput;
  weights: Record<string, ExerciseWeightInput>;
  history: WorkoutLogInput[]; // Oldest to newest, including the last saved workout.
  units: Units;
  base?: Units;
  factor: number;
  fit?: LoadFit;
};

function lastLift(history: WorkoutLogInput[], key: string) {
  for (let i = history.length - 1; i >= 0; i--) {
    const row = history[i];
    const lift = row.exercises.find(ex => ex.key === key && ex.sets.length > 0);
    if (!lift) continue;
    const plan = getProgramDay(row.day).exercises.find(ex => ex.key === key);
    const expected = plan ? getSetsForWeek(plan, row.week, row.cycle % 6 === 0) : lift.sets.length;
    return { sets: lift.sets, expected };
  }
}

export function liftTarget(exercise: ProgramExercise, plan: Plan): LiftTarget {
  const { cycle, weights, history, units, factor } = plan;
  const sets = getSetsForWeek(exercise, cycle.week_number, cycle.is_deload);
  const row = weights[exercise.key];
  const { display } = measures(plan.base ?? units, units);
  const planned = getTargetWeight(exercise.key, weights, cycle, factor, plan.fit);
  const weight = row ? display(planned) : null;
  const target = (cue: string, reason: string): LiftTarget => ({ exercise, sets, weight, cue, reason });
  if (weight == null) return target("Set weight", "Choose a working weight in Settings.");
  if (factor < 1) return target("Easing back", `The return plan uses ${Math.round(factor * 100)}% of your target weight.`);
  if (cycle.is_deload) return target("Lighter week", "This cycle removes two sets from the usual plan.");

  const prior = lastLift(history, exercise.key);
  if (row.pr_status === "failed" && cycle.cycle_number > 1) {
    return target("Working weight", "You missed the heavier attempt. Use your working weight for this cycle.");
  }
  const attempt = cycle.cycle_number > 1 && row.pr_status === "pending" && row.pr != null;
  if (!prior) {
    return attempt
      ? target("New target", "Complete every planned set at this weight to meet the cycle goal.")
      : target("Starting weight", "This is your first target for this rep range.");
  }

  const complete = prior.sets.filter(s => !s.failed && s.reps >= exercise.reps);
  if (complete.length < prior.expected || complete.length < prior.sets.length) {
    return target("Finish all sets", `Last time you hit ${exercise.reps} reps on ${complete.length} of ${prior.expected} planned sets.`);
  }
  // A single heavier top set isn't a repeatable working weight.
  const previous = Math.min(...complete.map(s => s.weight));
  const lastWeight = display(previous);
  const delta = display(planned - previous);
  if (delta > 0) {
    return target(`+${delta} ${units}`, `You completed all ${prior.expected} sets at ${lastWeight} ${units} or more. ${attempt ? "This is the next cycle goal." : "Your plan now calls for a heavier weight."}`);
  }
  if (delta < 0) {
    return target("Plan weight", `Last time you used at least ${lastWeight} ${units}. Your current plan calls for ${weight} ${units}.`);
  }
  if (sets !== prior.expected) {
    const diff = sets - prior.expected;
    return target(`${diff > 0 ? "+" : "−"}${Math.abs(diff)} set${Math.abs(diff) === 1 ? "" : "s"}`,
      `Last time you completed ${prior.expected} sets. Keep the weight and aim for ${sets} this time.`);
  }
  if (exercise.type === "black" && complete.every(s => display(s.weight) === weight)) {
    const reps = complete.reduce((sum, set) => sum + set.reps, 0);
    return target("+1 rep total", `You logged ${reps} reps across ${sets} sets. Try for ${reps + 1} total at the same weight.`);
  }
  return target("Repeat", `Repeat ${sets} sets of ${exercise.reps} at the same weight for this part of the cycle.`);
}

// Show each lift at its next appearance. Do not assume success on any
// unfinished lift or advance the actual plan while looking ahead.
export function upcomingTargets(
  plan: Plan, increments: Record<string, IncrementInput>
): TrainingTargets[] {
  const days: TrainingTargets[] = [];
  const seen = new Set<string>();
  let { cycle, weights } = plan;
  for (let i = 0; i < DAY_SEQUENCE.length; i++) {
    const lifts: LiftTarget[] = [];
    for (const exercise of getProgramDay(cycle.next_day).exercises) {
      if (seen.has(exercise.key)) continue;
      const lift = liftTarget(exercise, { ...plan, weights, cycle });
      if (lift.sets > 0) {
        seen.add(exercise.key);
        lifts.push(lift);
      }
    }
    days.push({ cycle, lifts });
    const next = advanceCycleState(cycle);
    if (next.cycle_number !== cycle.cycle_number) {
      weights = resetPrsForNewCycle(weights, increments, next.cycle_number, plan.fit);
    }
    cycle = next;
  }
  return days;
}
