import { volume } from "./measures";
import { getProgramDay, getSetsForWeek } from "./program";
import { recordCount } from "./records";
import { scheduledKey } from "./swaps";
import type { ExerciseLog, WorkoutLogInput } from "./types";
import { workoutSeconds } from "./utils/date";

export function prescribed(row: WorkoutLogInput, ex: ExerciseLog) {
  if (ex.planned_sets != null) return ex.planned_sets;
  const lift = getProgramDay(row.day).exercises.find(p => p.key === scheduledKey(ex));
  return lift ? getSetsForWeek(lift, row.week, row.cycle % 6 === 0) : null;
}

// Count each program slot once. A barbell set and its two replacement
// sets are still one three-set prescription. Missing slots count as open.
export function workoutStats(row: WorkoutLogInput) {
  const planned = new Map(getProgramDay(row.day).exercises.map(ex =>
    [ex.key, getSetsForWeek(ex, row.week, row.cycle % 6 === 0)]));
  const completed = new Map<string, number>();
  let logged = 0;
  for (const ex of row.exercises) {
    const key = scheduledKey(ex);
    if (ex.planned_sets != null && ex.planned_sets > 0) planned.set(key, ex.planned_sets);
    completed.set(key, (completed.get(key) ?? 0) + ex.sets.length);
    logged += ex.sets.length;
  }
  const total = Array.from(planned.values()).reduce((a, b) => a + b, 0);
  const complete = total === logged && Array.from(planned).every(([k, n]) => (completed.get(k) ?? 0) === n);
  return { total, logged, complete, volume: volume(row.exercises), records: recordCount(row), seconds: workoutSeconds(row) };
}

function signature(exercises: ExerciseLog[]) {
  return exercises.filter(ex => ex.sets.length).map(ex => [ex.key, ex.reps].join(":")).sort().join("/");
}

// Input history is chronological, including any other workouts on this
// calendar day. Never use the selected row or a later workout as a baseline.
export function comparison(history: WorkoutLogInput[], row: WorkoutLogInput) {
  const at = history.findIndex(h => h.id === row.id);
  const current = workoutStats(row);
  const match = signature(row.exercises);
  let prior: WorkoutLogInput | undefined;
  let previous: ReturnType<typeof workoutStats> | undefined;
  for (let i = at === -1 ? history.length - 1 : at - 1; i >= 0; i--) {
    const h = history[i];
    if (h.day !== row.day || (h.cycle % 6 === 0) !== (row.cycle % 6 === 0) ||
        !match || signature(h.exercises) !== match) continue;
    const stats = workoutStats(h);
    // Prefer the same prescription. When weeks have different volumes,
    // show the counts side by side and call out the difference.
    if (!prior || stats.total === current.total) { prior = h; previous = stats; }
    if (stats.total === current.total) break;
  }
  return { current, prior, previous };
}
