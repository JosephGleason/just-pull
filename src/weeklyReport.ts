import { DAY_SEQUENCE } from "./program";
import { recordCount } from "./records";
import type { WorkoutLogInput } from "./types";
import { MS_PER_DAY, toDate } from "./utils/date";

// Input dates are already local calendar days (see useWorkoutHistory).
// Shift date labels in UTC so a 23- or 25-hour day can't move a workout.
function shiftDay(date: string, days: number) {
  return new Date(toDate(date).getTime() + days * MS_PER_DAY).toISOString().slice(0, 10);
}

export function weekStart(day: string) {
  return shiftDay(day, -((toDate(day).getUTCDay() + 6) % 7));
}

type TopSet = { key: string; name: string; reps: number; weight: number };

function totals(history: WorkoutLogInput[], from: string, through: string) {
  const days = new Set<string>();
  const best = new Map<string, TopSet>();
  let sessions = 0, sets = 0, reps = 0, volume = 0, records = 0;
  for (const row of history) {
    if (row.date < from || row.date > through || !row.exercises.some(ex => ex.sets.length)) continue;
    sessions++;
    days.add(row.date);
    records += recordCount(row);
    for (const ex of row.exercises) {
      for (const set of ex.sets) {
        // A missed target can still include real reps. Count those reps in
        // volume, but never use a miss as a strength comparison.
        sets++;
        if (set.reps <= 0) continue;
        reps += set.reps;
        volume += set.weight * set.reps;
        if (ex.type === "black" || set.failed || set.reps < ex.reps) continue;
        if (set.weight <= (best.get(ex.key)?.weight ?? -1)) continue;
        best.set(ex.key, { key: ex.key, name: ex.name, reps: ex.reps, weight: set.weight });
      }
    }
  }
  return { days, sessions, sets, reps, volume: Number(volume.toFixed(2)), records, best };
}

export function weeklyReport(history: WorkoutLogInput[], today: string, weeksAgo = 0) {
  const offset = Math.max(0, Math.trunc(weeksAgo));
  const start = shiftDay(weekStart(today), -7 * offset);
  const end = shiftDay(start, 6);
  const through = offset > 0 ? end : today;
  const current = totals(history, start, through);
  const priorStart = shiftDay(start, -7);
  const priorThrough = shiftDay(through, -7);
  const previous = totals(history, priorStart, priorThrough);
  const strength = [...current.best.values()].map(lift => {
    const prior = previous.best.get(lift.key);
    return { ...lift, delta: prior ? Number((lift.weight - prior.weight).toFixed(2)) : null };
  });
  return {
    start, end, through, priorStart, priorThrough, current, previous, strength,
    goal: DAY_SEQUENCE.length,
    canGoBack: history.some(w => w.date < start && w.exercises.some(ex => ex.sets.length)),
    days: Array.from({ length: 7 }, (_, i) => {
      const date = shiftDay(start, i);
      return { date, trained: current.days.has(date), future: date > today };
    }),
  };
}
