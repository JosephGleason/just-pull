import type { ExerciseLog, WorkoutLogInput } from "./types";

export type LiftWin = {
  key: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
  previous?: number;
  kind: "best" | "program";
};

// The program uses a successful attempt to advance the training cycle. A
// personal best is a separate comparison with earlier work at this rep range.
// Run only after completedExercises has removed provisional attempt flags.
export function workoutRecords(
  completed: ExerciseLog[],
  targets: number[],
  history: WorkoutLogInput[]
) {
  const best = new Map<string, number>();
  for (const workout of history) {
    for (const ex of workout.exercises) {
      for (const set of ex.sets) {
        if (set.failed || set.reps < ex.reps || set.reps <= 0) continue;
        best.set(ex.key, Math.max(best.get(ex.key) ?? 0, set.weight));
      }
    }
  }

  const wins: LiftWin[] = [];
  const exercises = completed.map((ex, i) => {
    if (ex.type === "black" || !targets[i] || ex.sets.length !== targets[i] ||
        ex.sets.some(set => set.failed || set.reps < ex.reps)) return ex;
    const previous = best.get(ex.key);
    // Use the load hit on every prescribed set, even if one set was heavier.
    const weight = Math.min(...ex.sets.map(s => s.weight));
    const improved = previous != null && weight > previous;
    const program = ex.sets.some(s => s.is_pr);
    if (!improved && !program) return ex;
    wins.push({
      key: ex.key, name: ex.name, sets: ex.sets.length, reps: ex.reps, weight,
      previous, kind: improved ? "best" : "program",
    });
    // Keep one star on the finishing set. Don't call a repeat or a lower
    // target after a reset a personal best. A verified program PR with no
    // earlier comparable log retains the program's own star.
    const star = improved || (program && previous == null);
    return { ...ex, sets: ex.sets.map((s, j) => ({ ...s, is_pr: star && j === ex.sets.length - 1 })) };
  });
  return { wins, exercises };
}

// Earlier versions sometimes starred every set. Count the lift once.
export function recordCount(row: WorkoutLogInput) {
  return new Set(row.exercises.filter(ex =>
    ex.sets.some(s => s.is_pr && !s.failed && s.reps >= ex.reps)
  ).map(ex => ex.key)).size;
}
