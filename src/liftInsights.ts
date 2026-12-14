import { eachWeight, pairedLift } from "./setEntry";
import type { ExerciseLog, Units, WorkoutLogInput } from "./types";
import { prescribed } from "./workoutStats";

type Visit = { row: WorkoutLogInput; lift: ExerciseLog };
export type RepBest = { weight: number; reps: number; date: string; prior?: number };
export type CycleBest = {
  cycle: number; date: string; weight: number; averageReps: number; sets: number;
};

function fullLift({ row, lift }: Visit): CycleBest | undefined {
  if (!lift.sets.length || lift.sets.length !== prescribed(row, lift) || row.cycle % 6 === 0 ||
      lift.sets.some(set => set.failed || set.reps < lift.reps)) return;
  return {
    cycle: row.cycle, date: row.date, weight: Math.min(...lift.sets.map(set => set.weight)),
    averageReps: lift.sets.reduce((total, set) => total + set.reps, 0) / lift.sets.length,
    sets: lift.sets.length,
  };
}

// Round only for equality. In storage a kg to lb round trip can leave a
// tiny fraction. Compare all loads in the account's original units.
const hundredths = (value: number) => Math.round(value * 100);
const equals = (a: number, b: number) => hundredths(a) === hundredths(b);

function stronger(a: CycleBest, b: CycleBest) {
  if (!equals(a.weight, b.weight)) return a.weight > b.weight;
  if (!equals(a.averageReps, b.averageReps)) return a.averageReps > b.averageReps;
  return a.sets >= b.sets;
}

function analyze(visits: Visit[]) {
  const last = visits[visits.length - 1];
  const bestAtWeight = new Map<number, RepBest>();
  const peaks = new Map<number, CycleBest>();
  let firstThisCycle: CycleBest | undefined;
  let best: CycleBest | undefined;
  for (const visit of visits) {
    const { row, lift } = visit;
    const full = fullLift(visit);
    if (full) {
      const peak = peaks.get(row.cycle);
      if (!peak || stronger(full, peak)) peaks.set(row.cycle, full);
      if (!best || stronger(full, best)) best = full;
      if (row.cycle === last.row.cycle) firstThisCycle ??= full;
    }
    // One high-rep set counts for the rep table even on a shorter visit.
    // Compare it with earlier workouts, never another set in this workout.
    const inWorkout = new Map<number, RepBest>();
    for (const set of lift.sets) {
      if (set.failed || set.reps < lift.reps || !Number.isFinite(set.weight) || set.weight < 0) continue;
      const key = hundredths(set.weight);
      if (set.reps > (inWorkout.get(key)?.reps ?? 0)) {
        inWorkout.set(key, { weight: set.weight, reps: set.reps, date: row.date });
      }
    }
    for (const [key, entry] of inWorkout) {
      const previous = bestAtWeight.get(key);
      if (!previous || entry.reps > previous.reps) {
        bestAtWeight.set(key, { ...entry, prior: previous?.reps });
      }
    }
  }
  const cycles = [...peaks.values()];
  const current = peaks.get(last.row.cycle);
  const previous = peaks.get(last.row.cycle - 1);
  const baseline = previous ?? firstThisCycle;
  const change = current && baseline && current !== baseline ? current.weight - baseline.weight : undefined;
  let steady = current ? 1 : 0;
  // Interruptions, lighter cycles, fewer completed visits and rep progress
  // must never be called a plateau.
  if (current && fullLift(last)) {
    let newer = current;
    for (let i = last.row.cycle - 1; i > 0; i--) {
      const older = peaks.get(i);
      if (!older || !equals(older.weight, current.weight) ||
          !equals(older.averageReps, current.averageReps) || newer.sets !== older.sets) break;
      steady++;
      newer = older;
    }
  }
  const repBests = [...bestAtWeight.values()].sort((a, b) => b.weight - a.weight);
  return {
    lift: last.lift, date: last.row.date, cycle: last.row.cycle, deload: last.row.cycle % 6 === 0,
    latestComplete: !!fullLift(last), count: visits.length, cycles, best, repBests, current, baseline,
    change, steady, priorCycle: !!previous,
  };
}

export type Insight = ReturnType<typeof analyze>;

// History arrives oldest first. Keep different rep goals and equipment
// separate, even if they share a movement name.
export function liftInsights(history: WorkoutLogInput[], onlyKey?: string): Insight[] {
  const groups = new Map<string, Visit[]>();
  for (const row of history) {
    for (const lift of row.exercises) {
      if ((onlyKey && lift.key !== onlyKey) || !lift.sets.length) continue;
      const key = `${lift.key}/${lift.reps}`;
      const group = groups.get(key) ?? [];
      group.push({ row, lift });
      groups.set(key, group);
    }
  }
  return [...groups.values()].map(analyze).sort((a, b) => b.date.localeCompare(a.date));
}

export function singleLoad(lift: ExerciseLog, weight: number) {
  return pairedLift(lift) ? eachWeight(weight) : weight;
}

// Markers are references for the display, never the next prescription.
export function milestone(info: Insight, units: Units, display: (n: number) => number) {
  if (!info.best) return;
  const weight = singleLoad(info.lift, display(info.best.weight));
  const light = info.lift.type === "black" || pairedLift(info.lift) || info.lift.key.startsWith("chinups")
    || weight < (units === "lb" ? 50 : 20);
  const tick = units === "lb" ? (light ? 5 : 25) : (light ? 2.5 : 10);
  const next = (Math.floor(weight / tick) + 1) * tick;
  return { weight, next, left: Number((next - weight).toFixed(3)) };
}
