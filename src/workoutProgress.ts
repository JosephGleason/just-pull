import { getProgramDay, getSetsForWeek } from "./program";
import type { CurrentSessionData, ExerciseLog, ExerciseWeightInput, WorkoutLogRow } from "./types";

// Both the logger and its navigation use the same prescription. A tab's
// position never tells us whether the lifter actually did those sets.
export function getSetTargets(session: CurrentSessionData, deload: boolean): number[] {
  const { exercises } = getProgramDay(session.day);
  return session.exercises.map(({ key }) => {
    const plan = exercises.find((exercise) => exercise.key === key);
    return plan ? getSetsForWeek(plan, session.week, deload) : 0;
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

// The summary and the saved result must agree. Finishing early must not
// promote a heavier weight on the strength of only part of the plan.
function earnedRecord(
  exercise: ExerciseLog,
  target: number,
  weight: ExerciseWeightInput | undefined
): boolean {
  if (exercise.type === "black" || weight?.pr_status !== "pending" || weight.pr == null)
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
