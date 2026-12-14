import { getProgramDay, getSetsForWeek } from "./program";
import { alternatives, earlierCount, scheduledKey } from "./swaps";
import { getSetTargets, nextUnfinished } from "./workoutProgress";
import { MAX_LOAD } from "./utils/plates";
import type {
  CurrentSessionData, CycleStateInput, LiftPair, SessionExercise, Units, WorkoutPosition,
} from "./types";

export type PlanSlot = {
  key: string; // The original exercise, even when doing a different movement.
  swap?: string;
  load?: number; // In the account's original unit. Never changes the program.
};
export type DayPlan = { stamp: string; slots: PlanSlot[]; pairs: LiftPair[] };

export function regularPlan(cycle: CycleStateInput, base: Units): DayPlan {
  const slots = getProgramDay(cycle.next_day).exercises
    .filter(ex => getSetsForWeek(ex, cycle.week_number, cycle.is_deload) > 0)
    .map(ex => ({ key: ex.key }));
  return {
    stamp: [base, cycle.cycle_number, cycle.week_number, cycle.next_day, Number(cycle.is_deload)].join("/"),
    slots, pairs: [],
  };
}

export function pairing(pairs: LiftPair[] | undefined, key: string) {
  return pairs?.find(pair => pair.first === key || pair.second === key);
}

export function partner(pair: LiftPair, key: string) {
  return pair.first === key ? pair.second : pair.first;
}

export function validPairs(pairs: LiftPair[], keys: string[]) {
  if (!Array.isArray(pairs)) return false;
  const available = new Set(keys);
  return pairs.every(pair => !!pair && typeof pair.restEach === "boolean" &&
    (!pair.waitingFor || pair.waitingFor === pair.first || pair.waitingFor === pair.second) &&
    available.delete(pair.first) && available.delete(pair.second));
}

export function togglePair(pairs: LiftPair[], first: string, second?: string, restEach = false) {
  const free = pairs.filter(p => ![p.first, p.second].some(k => k === first || k === second));
  return second && first !== second ? [...free, { first, second, restEach }] : free;
}

export function moveSlot(plan: DayPlan, key: string, by: 1 | -1): DayPlan {
  const slots = [...plan.slots];
  const from = slots.findIndex(s => s.key === key);
  const to = from + by;
  if (from < 0 || !slots[to]) return plan;
  [slots[from], slots[to]] = [slots[to], slots[from]];
  return { ...plan, slots };
}

// Recreate the movements from the program and known alternatives. Local
// preferences can select an order and loads but never supply sets or awards.
export function plannedSession(cycle: CycleStateInput, base: Units, plan: DayPlan): CurrentSessionData | null {
  const standard = regularPlan(cycle, base);
  if (plan?.stamp !== standard.stamp || !Array.isArray(plan.slots) ||
      plan.slots.length !== standard.slots.length || !validPairs(plan.pairs, standard.slots.map(s => s.key))) return null;
  const remaining = new Set(standard.slots.map(s => s.key));
  const exercises: SessionExercise[] = [];
  for (const slot of plan.slots) {
    if (!slot || !remaining.delete(slot.key)) return null;
    const standardLift = getProgramDay(cycle.next_day).exercises.find(e => e.key === slot.key)!;
    const { name, key, type, reps } = standardLift;
    const original: SessionExercise = { name, key, type, reps, sets: [] };
    const load = slot.load;
    // A load typed in lb can be stored in kg, and vice versa.
    if (load !== undefined && (!Number.isFinite(load) || load <= 0 || load > MAX_LOAD * (base === "lb" ? 2.205 : 1))) return null;
    if (slot.swap !== undefined) {
      const alt = alternatives(original).find(o => o.key === slot.swap);
      if (!alt || !load) return null;
      exercises.push({ ...original, name: alt.name, key: alt.key, replaces: key, startingWeight: load });
    } else {
      if (load !== undefined && !usesBarbell(original)) return null;
      // Keep the chosen rack load even after a missed rep. The program
      // target for record attempts still comes from the prescribed lift.
      exercises.push(load == null ? original : { ...original, startingWeight: load });
    }
  }
  const session: CurrentSessionData = {
    day: cycle.next_day, week: cycle.week_number, cycle: cycle.cycle_number, started_at: "", exercises,
    ...(plan.pairs.length ? { pairs: plan.pairs.map(({ first, second, restEach }) => ({ first, second, restEach })) } : {}),
  };
  return session;
}

export function usesBarbell(lift: SessionExercise) {
  return !lift.replaces && !lift.key.startsWith("chinups") && lift.type !== "black";
}

export function countSession(session: CurrentSessionData, targets = getSetTargets(session, session.cycle % 6 === 0)) {
  let logged = 0, total = 0, finished = 0;
  session.exercises.forEach((ex, i) => {
    const prior = earlierCount(ex);
    logged += ex.sets.length + prior;
    total += targets[i] + prior;
    if (ex.sets.length >= targets[i]) finished++;
  });
  return { total, logged, finished, left: Math.max(0, total - logged), lifts: session.exercises.length };
}

// The workout and Today must show the same pending entry after a restart.
export function pendingEntry(lift: SessionExercise, index: number, pos: WorkoutPosition, target: number) {
  const draft = pos.index === index && !pos.review ? pos.draft : pos.otherDrafts?.[index];
  const last = lift.sets[lift.sets.length - 1];
  const previous = last && !last.failed && last.reps >= lift.reps ? last.weight : undefined;
  return { load: draft?.load ?? previous ?? lift.startingWeight ?? target, reps: draft?.reps ?? lift.reps };
}

export function nextForPair(session: CurrentSessionData, targets: number[], index: number, skipped: ReadonlySet<number>) {
  const lift = session.exercises[index];
  if (!lift) return;
  const key = scheduledKey(lift);
  const pair = pairing(session.pairs, key);
  if (!pair) return;
  const other = session.exercises.findIndex(ex => scheduledKey(ex) === partner(pair, key));
  if (other < 0 || other === index || skipped.has(other)) return;
  const otherLift = session.exercises[other];
  if (otherLift.sets.length >= targets[other]) return;
  // Rest at the end of a round, even if the user opened the second tab first.
  return { index: other, rest: pair.restEach || pair.waitingFor === key };
}

export function pairsAfterSet(session: CurrentSessionData, targets: number[], index: number) {
  const next = nextForPair(session, targets, index, new Set(session.position?.skipped));
  const key = scheduledKey(session.exercises[index]);
  const pair = pairing(session.pairs, key);
  return session.pairs?.map(p => {
    if (p !== pair) return p;
    const { first, second, restEach } = p;
    return next && !next.rest ? { first, second, restEach, waitingFor: partner(p, key) } : { first, second, restEach };
  });
}

export function nextAfterSet(session: CurrentSessionData, targets: number[], pos: WorkoutPosition, seconds: number) {
  const skipped = new Set(pos.skipped);
  const pair = nextForPair(session, targets, pos.index, skipped);
  if (pair) return { index: pair.index, seconds: pair.rest ? seconds : 0 };
  const index = session.exercises[pos.index].sets.length + 1 < targets[pos.index] ? pos.index :
    nextUnfinished(session.exercises, targets, pos.index, skipped);
  return { index, seconds };
}
