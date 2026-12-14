import { comparison, prescribed, workoutStats } from "../workoutStats";
import { defaultGym } from "../gymData";
import { timeEstimate, typicalPace } from "../estimate";
import { plannedSession, regularPlan } from "../dayPlan";
import { getProgramDay } from "../program";
import { getSetTargets } from "../workoutProgress";
import { resumePosition } from "../resume";
import { measures } from "../measures";
import type { CycleStateInput, WorkoutLogInput } from "../types";

function sample(id = "a", minutes = 30): WorkoutLogInput {
  const exercises = getProgramDay(2).exercises.map(ex => ({
    ...ex, planned_sets: 3,
    sets: Array.from({ length: 3 }, () => ({ weight: 50, reps: ex.reps, is_pr: false, is_amrap: false })),
  }));
  const start = "2026-12-01T15:00:00Z";
  return { id, day: 2, cycle: 2, week: 1, date: "2026-12-01",
    completed_at: new Date(Date.parse(start) + minutes * 60000).toISOString(),
    exercises: exercises.map((ex, i) => i === 0 ? { ...ex, session_started_at: start } : ex) };
}

describe("workout reports", () => {
  it("counts a split slot once, historical stars once per lift, and all the actual weight", () => {
    const row = sample();
    const bench = row.exercises[0];
    const start = bench.sets.slice(0, 1);
    const swapped = { ...bench, key: "swap_db_bench_4", replaces: bench.key, sets: bench.sets.slice(1) };
    bench.sets = start;
    row.exercises.push(swapped);
    row.exercises[1].sets.forEach(s => s.is_pr = true);
    expect(workoutStats(row)).toEqual({ total: 12, logged: 12, complete: true, seconds: 1800, volume: 5400, records: 1 });
    expect(measures("lb", "kg").display(workoutStats(row).volume)).toBe(2449.4);
    row.exercises.pop();
    expect(workoutStats(row)).toMatchObject({ total: 12, logged: 10, complete: false });
    row.exercises.splice(2, 1);
    expect(workoutStats(row)).toMatchObject({ total: 12, logged: 7, complete: false });
  });

  it("matches same-day workouts in order and ignores later results, swapped equipment, goals and deloads", () => {
    const before = sample("before");
    const swap = sample("swap");
    swap.exercises[0] = { ...swap.exercises[0], key: "swap_db_bench_4", replaces: "bench_4" };
    const reps = sample("reps");
    reps.exercises[0].reps = 8;
    const today = sample("now");
    today.exercises.reverse();
    const previous = sample("most recent match");
    const all = [before, previous, swap, reps, { ...sample("deload"), cycle: 6 }, today, sample("future")];
    expect(comparison(all, today).prior).toBe(previous);
    expect(comparison(all, before).prior).toBeUndefined();
    expect(comparison(all, swap).prior).toBeUndefined();
    expect(comparison(all, reps).prior).toBeUndefined();
    expect(comparison(all, all[4]).prior).toBeUndefined();
  });

  it("prefers equal prescriptions and makes missing times explicit", () => {
    const old = sample("old");
    const recent = sample("recent");
    recent.exercises.forEach(ex => { ex.planned_sets = 4; });
    const now = sample("now");
    delete recent.exercises[0].session_started_at;
    expect(comparison([old, recent, now], now).prior).toBe(old);
    expect(comparison([recent, now], now).previous).toMatchObject({ seconds: null, total: 16 });
    delete now.exercises[0].planned_sets;
    expect(prescribed(now, now.exercises[0])).toBe(3);
    expect(prescribed(now, { ...now.exercises[0], key: "unknown" })).toBeNull();
  });
});

describe("workout time estimates", () => {
  const cycle: CycleStateInput = { cycle_number: 1, next_day: 2, week_number: 1, is_deload: false };
  const standard = regularPlan(cycle, "lb");
  const live = plannedSession(cycle, "lb", standard)!;
  const targets = getSetTargets(live, false);
  const position = resumePosition(live, targets);
  const now = new Date(2026, 11, 13, 23, 57).getTime();
  const none = { count: 0, seconds: null };

  it("uses a median across the last five complete timed visits to the same day", () => {
    const partial = sample("short");
    partial.exercises[0].sets.pop();
    const missing = sample("no clock");
    delete missing.exercises[0].session_started_at;
    const pace = typicalPace([sample("old", 50), sample("1", 21), sample("2", 20), sample("3", 19),
      sample("4", 22), sample("5", 99), { ...sample(), day: 1 }, partial, missing, sample("tap", 1),
      sample("overnight", 300)], 2);
    expect(pace).toEqual({ count: 5, seconds: 105 });
    expect(typicalPace([partial, missing], 2)).toEqual(none);
    const time = timeEstimate(live, targets, position, pace, defaultGym(), null, now);
    expect(time.minutes).toBe(21);
    expect(time.finish).toMatch(/tomorrow/);
  });

  it("uses the rack-independent timer plan until timed history exists, counting a live deadline only while active", () => {
    const gym = defaultGym();
    const scheduled = timeEstimate(live, targets, position, none, gym, null, now);
    expect(scheduled.samples).toBe(0);
    const rest = { endAt: now + 120000, totalDuration: 120 };
    const withRest = timeEstimate(live, targets, { ...position, rest }, none, gym, null, now);
    expect(withRest.minutes).toBe(scheduled.minutes + 2);
    expect(timeEstimate(live, targets, { ...position, rest }, none, gym, null, now + 120000).minutes).toBe(scheduled.minutes);
    const paired = plannedSession(cycle, "lb", { ...standard,
      pairs: [{ first: "bench_4", second: "incline_press_8", restEach: false }] })!;
    expect(timeEstimate(paired, targets, position, none, gym, null, now).minutes).toBe(scheduled.minutes - 9);
    paired.pairs![0].restEach = true;
    expect(timeEstimate(paired, targets, position, none, gym, null, now).minutes).toBe(scheduled.minutes);
    const finished = { ...live, exercises: sample().exercises };
    expect(timeEstimate(finished, targets, position, none, gym, null, now)).toMatchObject({ minutes: 0, left: 0 });
  });
});
