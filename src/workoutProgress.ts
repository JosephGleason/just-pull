import { getProgramDay, getSetsForWeek } from "./program";
import { earlierCount, performed, scheduledKey } from "./swaps";
import type { CurrentSessionData, ExerciseLog, ExerciseWeightInput, SessionExercise, WorkoutLogRow } from "./types";

// Both the logger and its navigation use the same prescription. A tab's
// position never tells us whether the lifter actually did those sets.
export function getSetTargets(session: CurrentSessionData, deload: boolean): number[] {
  const { exercises } = getProgramDay(session.day);
  return session.exercises.map(active => {
    const plan = exercises.find(exercise => exercise.key === scheduledKey(active));
    const planned = plan ? getSetsForWeek(plan, session.week, deload) : 0;
    return Math.max(0, planned - earlierCount(active));
  });
}

// Jumping to a free station leaves earlier work open. An explicit Skip takes
// it out of this pass, but the lifter can still pick it from the strip or review.
export function nextUnfinished(
  exercises: ExerciseLog[],
  targets: number[],
  after: number,
  skipped: ReadonlySet<number> = new Set()
): number {
  for (let offset = 1; offset <= exercises.length; offset++) {
    const index = (after + offset) % exercises.length;
    if (index === after || skipped.has(index)) continue;
    if (exercises[index].sets.length < targets[index]) return index;
  }
  return -1;
}

export interface PreviousLift {
  date: string;
  sets: ExerciseLog["sets"];
}

// History is sorted oldest first. Exercise keys distinguish 4-rep and 8-rep
// days for the same movement. A missed day has no sets to compare with.
export function lastPerformances(history: WorkoutLogRow[], key: string): PreviousLift[] {
  const recent: PreviousLift[] = [];
  for (let i = history.length - 1; i >= 0 && recent.length < 3; i--) {
    const workout = history[i];
    const lift = workout.exercises.find((exercise) => exercise.key === key);
    if (lift?.sets.length) recent.push({ date: workout.date, sets: lift.sets });
  }
  return recent;
}

// Give alternate lifts their own recent history without adding machine
// weights to the program's strength charts. Most recent movement first.
export function recentSwaps(history: WorkoutLogRow[]) {
  const groups = new Map<string, { lift: ExerciseLog; previous: PreviousLift[] }>();
  for (let i = history.length - 1; i >= 0; i--) {
    const workout = history[i];
    for (const ex of workout.exercises) {
      if (!ex.replaces || !ex.sets.length) continue;
      if (!groups.has(ex.key)) groups.set(ex.key, { lift: { ...ex, sets: [] }, previous: [] });
      const { previous } = groups.get(ex.key)!;
      if (previous.length < 3) previous.push({ date: workout.date, sets: ex.sets });
    }
  }
  return [...groups.values()];
}

// The summary and the saved result must agree. Finishing early must not
// promote a heavier weight on the strength of only part of the plan.
function earnedRecord(
  exercise: ExerciseLog,
  target: number,
  weight: ExerciseWeightInput | undefined
): boolean {
  if (exercise.replaces || exercise.type === "black" || weight?.pr_status !== "pending" || weight.pr == null)
    return false;
  const goal = weight.pr;
  return (
    target > 0 &&
    exercise.sets.length === target &&
    exercise.sets.every(
      (set) => set.is_pr && !set.failed && set.weight >= goal && set.reps >= exercise.reps
    )
  );
}

// In an active session is_pr means "attempting a record". History counts
// individual stars, so award one star on the set that earned the full lift.
// Never rewrite the active sets, since the lifter can return from review.
export function completedExercises(
  exercises: ExerciseLog[],
  targets: number[],
  weights: Record<string, ExerciseWeightInput>
): ExerciseLog[] {
  return exercises.map((exercise, index) => {
    if (!exercise.sets.some((set) => set.is_pr)) return exercise;
    const earned = earnedRecord(exercise, targets[index], weights[exercise.key]);
    return {
      ...exercise,
      sets: exercise.sets.map((set, i) => ({
        ...set,
        is_pr: earned && i === exercise.sets.length - 1,
      })),
    };
  });
}

// The review screen and save path share the same rows. A split slot displays
// the remaining set count on its active movement. Earning a record still
// requires the full prescription on a single movement.
export function reviewExercises(
  active: SessionExercise[],
  targets: number[],
  weights: Record<string, ExerciseWeightInput>
) {
  const rows: ExerciseLog[] = [];
  const recordTargets: number[] = [];
  const displayTargets: number[] = [];
  const positions: number[] = [];
  active.forEach((ex, i) => {
    const full = targets[i] + earlierCount(ex);
    for (const prior of ex.earlier ?? []) {
      rows.push(prior);
      recordTargets.push(full);
      displayTargets.push(prior.sets.length);
      positions.push(i);
    }
    rows.push(performed(ex));
    recordTargets.push(full);
    displayTargets.push(targets[i]);
    positions.push(i);
  });
  const completed = completedExercises(rows, recordTargets, weights);
  return { completed, recordTargets, displayTargets, positions };
}
