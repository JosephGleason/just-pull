import type { ExerciseLog, SessionExercise, Units, WorkoutLogInput } from "./types";

// Every persisted number stays in the unit used when the plan was set up.
// A display change never rewrites the plan, history, active session or nutrition.
const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

function measure(base: Units, units: Units, ratio: number) {
  function display(value: number) {
    const shown = base === units ? value : base === "lb" ? value * ratio : value / ratio;
    return Number(shown.toFixed(2));
  }
  function store(value: number, ...anchors: (number | undefined)[]) {
    // Logging a displayed target or editing just the reps must keep the exact
    // original weight, even if the converted number needed rounding.
    const original = anchors.find(n => n != null && display(n) === value);
    if (original != null) return original;
    if (base === units) return value;
    return Number((base === "lb" ? value / ratio : value * ratio).toFixed(8));
  }
  return { display, store };
}

// Add the unrounded numbers before converting once. Rounding each rep can
// otherwise add several pounds to a week of volume.
export function volume(exercises: ExerciseLog[]) {
  return exercises.reduce((sum, ex) =>
    ex.sets.reduce((subtotal, set) => subtotal + set.weight * set.reps, sum), 0);
}

export function measures(base: Units, units: Units = base) {
  const { display, store } = measure(base, units, KG_PER_LB);
  const height = measure(base, units, CM_PER_IN);
  function lift<T extends ExerciseLog>(exercise: T): T {
    return {
      ...exercise,
      sets: exercise.sets.map(set => ({ ...set, weight: display(set.weight) })),
    };
  }
  function slot(exercise: SessionExercise): SessionExercise {
    return {
      ...lift(exercise),
      earlier: exercise.earlier?.map(lift),
      startingWeight: exercise.startingWeight == null ? undefined : display(exercise.startingWeight),
    };
  }
  function history<T extends WorkoutLogInput>(rows: T[]): T[] {
    return rows.map(row => ({ ...row, exercises: row.exercises.map(lift) }));
  }
  return { base, units, display, store, height, lift, slot, history };
}
