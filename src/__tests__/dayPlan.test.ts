import {
  countSession, moveSlot, nextAfterSet, pairsAfterSet, pendingEntry, plannedSession, regularPlan, togglePair, validPairs,
} from "../dayPlan";
import { DAY_SEQUENCE } from "../program";
import { openLift, positionAfterSet, resumePosition } from "../resume";
import { alternatives, changeMovement, scheduledKey } from "../swaps";
import type { CurrentSessionData, CycleStateInput, SetLog } from "../types";
import { getSetTargets } from "../workoutProgress";
import { measures } from "../measures";

const cycle: CycleStateInput = { cycle_number: 2, week_number: 1, next_day: 2, is_deload: false };
const regular = regularPlan(cycle, "lb");
const pair = { first: "bench_4", second: "incline_press_8", restEach: false };
const ready = () => plannedSession(cycle, "lb", { ...regular, pairs: [pair] })!;
const set: SetLog = { weight: 185, reps: 4, is_pr: false, is_amrap: false };
const targets = [3, 3, 3, 3];

function record(session: CurrentSessionData, goals = targets) {
  const pos = resumePosition(session, goals);
  const route = nextAfterSet(session, goals, pos, 60);
  const position = positionAfterSet(pos, route.index !== pos.index, route.index, route.seconds, 1000);
  session.pairs = pairsAfterSet(session, goals, pos.index);
  const lift = session.exercises[pos.index];
  lift.sets.push({ ...set, reps: lift.reps });
  session.position = position;
  return position;
}

describe("a plan belongs to one visit", () => {
  it("keeps order, substitutes, units and parked loads without logging anything", () => {
    const plan = moveSlot(regular, "incline_press_8", -1);
    const kg = measures("lb", "kg");
    plan.slots[0] = { ...plan.slots[0], load: kg.store(47.5) };
    plan.slots[1] = { ...plan.slots[1], swap: "swap_db_bench_4", load: kg.store(32) };
    const session = plannedSession(cycle, "lb", plan)!;
    expect(session.started_at).toBe("");
    expect(session.exercises.map(scheduledKey)).toEqual(["incline_press_8", "bench_4", "flies_12", "tricep_ext_12"]);
    expect(session.exercises[1].key).toBe("swap_db_bench_4");
    expect(kg.display(session.exercises[1].startingWeight!)).toBe(32);
    expect(countSession(session)).toEqual({ total: 12, left: 12, logged: 0, finished: 0, lifts: 4 });
    const pos = openLift(resumePosition(session, targets), 1);
    expect(kg.display(pendingEntry(session.exercises[0], 0, pos, 105).load)).toBe(47.5);
    expect(kg.display(pendingEntry(session.exercises[1], 1, pos, 185).load)).toBe(32);
    expect(regular).toEqual(regularPlan(cycle, "lb"));
    expect(moveSlot(regular, "bench_4", -1)).toBe(regular);
    expect(moveSlot(regular, "bad", 1)).toBe(regular);
  });

  it("retains a rack adjustment after a missed rep without rewriting the goal", () => {
    const slots = [{ key: "bench_4", load: 185 }, ...regular.slots.slice(1)];
    const s = plannedSession(cycle, "lb", { ...regular, slots })!;
    s.exercises[0].sets.push({ ...set, reps: 2, failed: true });
    expect(pendingEntry(s.exercises[0], 0, resumePosition(s, targets), 186).load).toBe(185);
    expect(s.exercises[0].replaces).toBeUndefined();
  });

  it("rejects invalid, duplicate, incomplete, obsolete or foreign-unit plans", () => {
    for (const first of [
      { key: "flies_12" }, { key: "bad" }, { key: "bench_4", swap: "swap_db_bench_8", load: 70 },
      { key: "bench_4", swap: "swap_db_bench_4" }, { key: "bench_4", load: -1 },
      { key: "bench_4", load: Infinity }, { key: "bench_4", load: NaN },
    ]) {
      expect(plannedSession(cycle, "lb", { ...regular, slots: [first, ...regular.slots.slice(1)] })).toBeNull();
    }
    expect(plannedSession(cycle, "lb", { ...regular, slots: [] })).toBeNull();
    expect(plannedSession(cycle, "kg", regular)).toBeNull();
    expect(plannedSession({ ...cycle, week_number: 2 }, "lb", regular)).toBeNull();
    expect(plannedSession({ ...cycle, next_day: 1 }, "lb", regular)).toBeNull();
    expect(plannedSession({ ...cycle, cycle_number: 3 }, "lb", regular)).toBeNull();
    expect(plannedSession(cycle, "lb", { ...regular, pairs: [pair, pair] })).toBeNull();
    const keys = regular.slots.map(s => s.key);
    expect(validPairs([{ ...pair, first: pair.second }], keys)).toBe(false);
    expect(validPairs([{ ...pair, second: "alien" }], keys)).toBe(false);
    expect(togglePair([pair], "flies_12", "bench_4", true)).toEqual([{ first: "flies_12", second: "bench_4", restEach: true }]);
    expect(togglePair([pair], "bench_4")).toEqual([]);
  });

  it("defaults to the last successful weight, then the starting load after a miss, and honors a zero-rep draft", () => {
    const s = ready();
    const lift = s.exercises[0];
    lift.sets.push(set);
    expect(pendingEntry(lift, 0, resumePosition(s, targets), 170)).toEqual({ load: 185, reps: 4 });
    lift.sets.push({ ...set, failed: true });
    const pos = resumePosition(s, targets);
    expect(pendingEntry(lift, 0, pos, 170).load).toBe(170);
    pos.draft = { setIndex: 2, key: lift.key, reps: 0, load: 165 };
    expect(pendingEntry(lift, 0, pos, 170)).toEqual({ load: 165, reps: 0 });
  });
});

describe("supersets", () => {
  it("alternates, rests only after both, survives a restart, continues unpaired lifts and enters review", () => {
    let session = ready();
    for (let i = 0; i < 12; i++) {
      const pos = record(session);
      const expected = [1, 0, 1, 0, 1, 2, 2, 2, 3, 3, 3, 3][i];
      expect(pos.index).toBe(expected);
      expect(!!pos.rest).toBe(i < 11 && (i % 2 === 1 || i >= 6));
      expect(pos.review).toBe(i === 11);
      session = JSON.parse(JSON.stringify(session));
    }
    expect(countSession(session)).toMatchObject({ finished: 4, left: 0, logged: 12 });
  });

  it("can start at the second exercise halfway through and alternate with uneven counts", () => {
    const s = ready();
    s.exercises[0].sets.push(set);
    s.position = { skipped: [], index: 1, review: false };
    expect(record(s).rest).toBeUndefined();
    expect(record(s).rest?.endAt).toBe(61000);
    expect(record(s).rest).toBeUndefined();
    expect(record(s).rest?.endAt).toBe(61000);
    expect(record(s).index).toBe(2);
  });

  it("rest after each uses the active lift and skipped or completed partners do not trap a lifter", () => {
    const s = ready();
    s.pairs![0].restEach = true;
    expect(record(s).rest?.endAt).toBe(61000);
    s.position!.skipped = [0];
    expect(record(s).index).toBe(1);
    expect(record(s).index).toBe(1);
    expect(record(s).index).toBe(2);
    expect(countSession(s)).toMatchObject({ finished: 1, logged: 4, left: 8 });
    s.position = openLift(s.position!, 0);
    expect(record(s).index).toBe(0);
    expect(record(s).index).toBe(2);
  });

  it("keeps the original slot through a mid-round swap and counts earlier sets only once", () => {
    const s = ready();
    record(s);
    record(s);
    s.exercises[0] = changeMovement(s.exercises[0], { key: "swap_db_bench_4", weight: 70 })!;
    expect(getSetTargets(s, false)).toEqual([2, 3, 3, 3]);
    expect(record(s, getSetTargets(s, false)).index).toBe(1);
    expect(countSession(s)).toMatchObject({ total: 12, logged: 3, left: 9 });
    expect(record(s, getSetTargets(s, false)).index).toBe(0);
    expect(s.exercises[0].earlier![0].sets).toHaveLength(1);
  });

  it("finishes every day, week and reduced cycle in reversed order with two pairs and equipment swaps", () => {
    for (const next_day of DAY_SEQUENCE) for (const week_number of [1, 2, 3] as const) for (const is_deload of [false, true]) {
      const state = { next_day, week_number, cycle_number: is_deload ? 6 : 1, is_deload };
      const plan = regularPlan(state, "kg");
      const original = plannedSession(state, "kg", plan)!;
      plan.slots = original.exercises.map(ex => ({ key: ex.key, swap: alternatives(ex)[0].key, load: 30 })).reverse();
      for (let i = 1; i < plan.slots.length; i += 2) {
        plan.pairs.push({ first: plan.slots[i - 1].key, second: plan.slots[i].key, restEach: i > 1 });
      }
      const s = plannedSession(state, "kg", plan)!;
      const goals = getSetTargets(s, is_deload);
      const { total } = countSession(s);
      for (let n = 0; n < total; n++) {
        expect(record(s, goals).review).toBe(n === total - 1);
      }
      expect(s.exercises.map(ex => ex.sets.length)).toEqual(goals);
      expect(s.position?.rest).toBeUndefined();
    }
  });
});
