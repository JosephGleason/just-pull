import {
  body, editBody, lifter, liftProgress, lifts, logBody, nutrition, program, Refusal, removeBody, setJump,
  setNutrition, setPosition, setRest, setWorkingWeight, status, upcoming, week, workouts, type Account,
} from "../connector/core";
import { calculateNutrition } from "../hooks/useNutrition";
import { ALL_EXERCISE_KEYS, getProgramDay } from "../program";
import { liftTarget, upcomingTargets } from "../targets";
import type { ExerciseWeightInput, NutritionInput, ProgramExercise, TrainingDay, WorkoutLogInput } from "../types";

const uid = "user-1";
const bench = getProgramDay(2).exercises[0];
const now = new Date("2026-12-22T15:00:00Z");

function done(
  id: string, date: string, day: TrainingDay, lift: ProgramExercise, weight: number, reps: number[],
  extra: Partial<WorkoutLogInput> = {},
): WorkoutLogInput {
  return {
    id, date, day, week: 1, cycle: 1, completed_at: `${date}T18:00:00Z`,
    exercises: [{ ...lift, sets: reps.map(n => ({ weight, reps: n, is_pr: false, is_amrap: false })) }],
    ...extra,
  };
}

function weightRows(overrides: Record<string, Partial<ExerciseWeightInput>> = {}) {
  return ALL_EXERCISE_KEYS.map(key => ({
    exercise_key: key, working: 100, pr: null, pr_status: null, fail_count: 0, ...overrides[key],
  })) as Account["weights"];
}

function account(changes: Partial<Account> = {}): Account {
  return {
    uid,
    profile: { units: "lb", rest_timer_compound: 180, rest_timer_accessory: 90, onboarding_complete: true },
    cycle: { cycle_number: 1, week_number: 2, next_day: 2, is_deload: false },
    session: null,
    weights: weightRows(),
    increments: [{ exercise_key: "bench_4", increment: 5 }],
    workouts: [
      done("a", "2026-12-15", 2, bench, 100, [4, 4, 4]),
      done("b", "2026-12-19", 2, bench, 105, [4, 4, 3]),
    ],
    bodyLog: [
      { id: "b1", date: "2026-11-01", weight: 210, body_fat_percent: 25 },
      { id: "b2", date: "2026-12-01", weight: 208, body_fat_percent: 24 },
    ],
    nutrition: { age: 40, weight: 208, height: 74, sex: "male", activity_level: "sedentary", goal: "cut" },
    preferences: {},
    ...changes,
  };
}

const see = (changes: Partial<Account> = {}, options: { timeZone?: string; now?: Date } = {}) =>
  lifter(account(changes), { now, ...options });

describe("seeing the lifter the way the app does", () => {
  it("uses the lifter's own calendar day, not the server's", async () => {
    const late = new Date("2026-12-23T02:30:00Z");
    expect((await see({}, { now: late })).today).toBe("2026-12-23");
    expect((await see({}, { now: late, timeZone: "America/New_York" })).today).toBe("2026-12-22");
    await expect(see({}, { timeZone: "Mars/Olympus" })).rejects.toThrow(Refusal);
  });

  it("moves an old evening workout back to the day it was done", async () => {
    // Saved by an older version as the UTC day of completion.
    const evening = done("c", "2026-12-21", 3, bench, 100, [4], { completed_at: "2026-12-21T01:30:00Z" });
    const explicit = done("d", "2026-12-18", 3, bench, 100, [4], { completed_at: "2026-12-19T01:30:00Z" });
    const l = await see({ workouts: [evening, explicit] }, { timeZone: "America/New_York" });
    expect(l.history.map(w => [w.id, w.date])).toEqual([["d", "2026-12-18"], ["c", "2026-12-20"]]);
  });

  it("leaves out removed rows and reads display units and plates from the account preferences", async () => {
    const l = await see({
      workouts: [...account().workouts, { ...done("x", "2026-12-20", 2, bench, 500, [4]), deleted: true }],
      weights: weightRows({ bench_4: { deleted: true } as never }),
      preferences: { jp_g1_units: "kg", jp_g1_r_bench: 120, jp_g1_n_bench: "Pins at 4", other_app: 1 },
    });
    expect(l.history.map(w => w.id)).toEqual(["a", "b"]);
    expect(l.weights.bench_4).toBeUndefined();
    expect([l.base, l.units]).toEqual(["lb", "kg"]);
    expect(l.gym.rests).toEqual({ bench: 120 });
  });

  it("falls back to the standard rack when the saved preferences can't be read", async () => {
    const l = await see({ preferences: { jp_g1_lb: "not a rack" } });
    expect(l.gym.racks.lb.bar).toBe(45);
  });

  it("treats a cycle row the app would reject as not set up", async () => {
    const l = await see({ cycle: { cycle_number: 0, week_number: 2, next_day: 2, is_deload: false } });
    expect(l.cycle).toBeNull();
    expect(status(l)).toMatchObject({ setup_finished: false, next_workout: null });
    expect(upcoming(l).workouts).toEqual([]);
  });
});

describe("reading", () => {
  it("gives the next workout exactly as the app's targets do", async () => {
    const l = await see();
    const next = status(l).next_workout!;
    expect(next).toMatchObject({ cycle: 1, week: 2, day: 2, lighter_cycle: false });
    const expected = getProgramDay(2).exercises.map(ex =>
      liftTarget(ex, { cycle: l.cycle!, weights: l.weights, history: l.history, units: "lb", base: "lb", factor: 1, fit: l.fit }));
    expect(next.lifts.map(t => [t.lift, t.sets, t.weight, t.cue, t.why]))
      .toEqual(expected.map(t => [t.exercise.key, t.sets, t.weight, t.cue, t.reason]));
    expect(next.lifts[0]).toMatchObject({ lift: "bench_4", reps: 4, rest_seconds: 180 });
    expect(next.lifts[2]).toMatchObject({ lift: "flies_12", reps_or_more: true, rest_seconds: 90 });
    expect(status(l)).toMatchObject({
      today: "2026-12-22", weight_unit: "lb", setup_finished: true, easing_back: null, workouts_logged: 2,
      last_workout: { date: "2026-12-19", day: 2, days_ago: 3 },
    });
  });

  it("eases back and restarts at week 1 after three weeks away", async () => {
    const l = await see({ workouts: [done("a", "2026-11-20", 2, bench, 100, [4, 4, 4])] });
    const report = status(l);
    expect(report.next_workout).toMatchObject({ week: 1, day: 1 });
    expect(report.easing_back).toMatchObject({
      percent_of_usual_weight: 80, first_workout_back_restarts_at_week_1: true,
    });
    expect(report.next_workout!.lifts[0]).toMatchObject({ lift: "deadlift_4", weight: 80, cue: "Easing back" });
    expect(lifts(l).lifts.find(x => x.lift === "bench_4")).toMatchObject({ working_weight: 100, weight_to_use_next: 80 });
  });

  it("keeps the day of a workout already under way", async () => {
    const l = await see({
      workouts: [done("a", "2026-11-20", 2, bench, 100, [4, 4, 4])],
      session: { started_at: "2026-12-22T14:00:00Z", day: 2, week: 2, cycle: 1, exercises: [{ ...bench, sets: [{ weight: 80, reps: 4, is_pr: false, is_amrap: false }] }] },
    });
    const report = status(l);
    expect(report.next_workout).toMatchObject({ week: 2, day: 2 });
    expect(report.workout_in_progress).toMatchObject({ day: 2, lifts: [{ lift: "bench_4", sets_logged: [{ weight: 80, reps: 4 }] }] });
  });

  it("lists the next five workouts from the app's own look-ahead", async () => {
    const l = await see();
    const expected = upcomingTargets(
      { cycle: l.cycle!, weights: l.weights, history: l.history, units: "lb", base: "lb", factor: 1, fit: l.fit }, l.increments);
    const shown = upcoming(l).workouts;
    expect(shown.map(d => [d.cycle, d.week, d.day])).toEqual(expected.map(d => [d.cycle.cycle_number, d.cycle.week_number, d.cycle.next_day]));
    expect(shown.map(d => d.lifts.map(t => t.lift))).toEqual(expected.map(d => d.lifts.map(t => t.exercise.key)));
  });

  it("lists workouts newest first, in the units the lifter sees", async () => {
    const l = await see({ preferences: { jp_g1_units: "kg" } });
    const all = workouts(l);
    expect(all).toMatchObject({ weight_unit: "kg", total: 2, shown: 2 });
    expect(all.workouts.map(w => w.id)).toEqual(["b", "a"]);
    expect(all.workouts[0].lifts[0]).toMatchObject({ lift: "bench_4", target_reps: 4, sets: [{ weight: 47.63, reps: 4 }, { weight: 47.63, reps: 4 }, { weight: 47.63, reps: 3 }] });
    expect(all.workouts[0]).toMatchObject({ sets: 3, volume: 523.9 });
    expect(workouts(l, { limit: 1 }).workouts.map(w => w.id)).toEqual(["b"]);
    expect(workouts(l, { to: "2026-12-16" }).workouts.map(w => w.id)).toEqual(["a"]);
    expect(() => workouts(l, { from: "last week" })).toThrow(Refusal);
    expect(() => workouts(l, { from: "2026-02-30" })).toThrow(Refusal);
  });

  it("describes each lift's weights and cycle goal", async () => {
    const l = await see({
      cycle: { cycle_number: 2, week_number: 1, next_day: 2, is_deload: false },
      weights: weightRows({ bench_4: { working: 100, pr: 105, pr_status: "pending" } }),
    });
    const all = lifts(l).lifts;
    expect(all.map(x => x.lift)).toEqual([...ALL_EXERCISE_KEYS]);
    expect(all.find(x => x.lift === "bench_4")).toMatchObject({
      name: "Bench", reps: 4, kind: "compound", trained_on_days: [2],
      working_weight: 100, weight_to_use_next: 105,
      cycle_goal: { weight: 105, state: "not attempted yet", cycles_missed_in_a_row: 0 },
      jump_per_cycle: 5,
      best_estimated_one_rep_max: 119,
      last_done: { date: "2026-12-19" },
    });
    const curls = all.find(x => x.lift === "curls_12")!;
    expect(curls).toMatchObject({ kind: "accessory", trained_on_days: [1, 6], last_done: null, best_estimated_one_rep_max: null });
    expect(curls).not.toHaveProperty("cycle_goal");
  });

  it("follows one lift, or every rep range of a movement, through history", async () => {
    const bench8 = getProgramDay(5).exercises[1];
    const l = await see({ workouts: [...account().workouts, done("c", "2026-12-21", 5, bench8, 80, [8, 8, 8])] });
    const one = liftProgress(l, { lift: "bench_4" });
    expect(one).toMatchObject({ lifts: ["bench_4"], times_done: 2, heaviest_completed: 105, best_estimated_one_rep_max: 119, estimated_one_rep_max_change_since_first: 6 });
    expect(one.sessions.map(s => s.date)).toEqual(["2026-12-19", "2026-12-15"]);
    expect(one.sessions[0].sets[2]).toEqual({ weight: 105, reps: 3 });
    expect(liftProgress(l, { lift: "Bench" })).toMatchObject({ lifts: ["bench_4", "bench_8"], times_done: 3 });
    expect(liftProgress(l, { lift: "bench", limit: 1 }).sessions).toHaveLength(1);
    expect(() => liftProgress(l, { lift: "burpees" })).toThrow(Refusal);
  });

  it("shows the body log with a blank body fat as unknown", async () => {
    const l = await see({ bodyLog: [...account().bodyLog, { id: "b3", date: "2026-12-20", weight: 206, body_fat_percent: 0 }, { id: "gone", date: "2026-12-21", weight: 1, body_fat_percent: 1, deleted: true }] });
    const log = body(l);
    expect(log).toMatchObject({ total: 3, latest: { id: "b3", weight: 206, body_fat_percent: null, lean_mass: null } });
    expect(log.entries.map(e => e.id)).toEqual(["b3", "b2", "b1"]);
    expect(log.entries[1]).toMatchObject({ weight: 208, body_fat_percent: 24, lean_mass: 158.1 });
    expect(log.change_over_entries_shown).toMatchObject({ from: "2026-11-01", to: "2026-12-20", weight: -4, body_fat_percent: null });
    expect(body(l, { limit: 2 }).change_over_entries_shown).toMatchObject({ from: "2026-12-01", weight: -2 });
  });

  it("works out calorie targets with the app's formula", async () => {
    const l = await see();
    const expected = calculateNutrition(account().nutrition as never, "lb");
    expect(nutrition(l)).toMatchObject({
      set_up: true, age: 40, body_weight: 208, height: 74, height_unit: "in", goal: "cut",
      daily_targets: { calories: expected.calories, protein_grams: expected.protein, fat_grams: expected.fat, carb_grams: expected.carbs },
    });
    expect(nutrition(await see({ nutrition: null }))).toMatchObject({ set_up: false });
    expect(nutrition(await see({ nutrition: { weight: 208 } }))).toMatchObject({ set_up: true, daily_targets: null });
    expect(nutrition(await see({ preferences: { jp_g1_units: "kg" } }))).toMatchObject({ body_weight: 94.35, height: 187.96, height_unit: "cm" });
  });

  it("sums up a week in plain values", async () => {
    const l = await see();
    const report = week(l);
    expect(report).toMatchObject({
      week: { from: "2026-12-21", to: "2026-12-27", counted_through: "2026-12-22" },
      workouts_planned_per_week: 5, days_trained: [], this_week: { workouts: 0 }, has_earlier_weeks: true,
    });
    const last = week(l, 1);
    expect(last).toMatchObject({
      week: { from: "2026-12-14", to: "2026-12-20" }, days_trained: ["2026-12-15", "2026-12-19"],
      this_week: { workouts: 2, sets: 6, reps: 23, volume: 2355 },
      top_sets: [{ lift: "bench_4", weight: 105, change_from_week_before: null }],
    });
    // Nothing a JSON reply would drop or mangle.
    for (const reply of [report, last, status(l), upcoming(l), workouts(l), lifts(l), body(l), nutrition(l), program()]) {
      expect(JSON.parse(JSON.stringify(reply))).toEqual(reply);
    }
  });

  it("describes the program", () => {
    const plan = program();
    expect(plan.days.map(d => d.day)).toEqual([1, 2, 3, 5, 6]);
    expect(plan.days[0].lifts[0]).toEqual({ lift: "deadlift_4", name: "Deadlift", reps: 4, kind: "heavy compound", sets_by_week: [4, 5, 6] });
  });
});

describe("changing", () => {
  it("logs a body measurement and feeds the calorie targets, like the app's form", async () => {
    const l = await see();
    const planned = logBody(l, { weight: 205.5 }, "new-id");
    expect(planned.changes).toEqual([
      { table: "body_log", op: "insert", row: { id: "new-id", date: "2026-12-22", weight: 205.5, body_fat_percent: 24, user_id: uid } },
      { table: "nutrition_settings", op: "upsert", row: { age: 40, weight: 205.5, height: 74, sex: "male", activity_level: "sedentary", goal: "cut", id: uid } },
    ]);
    expect(planned.result).toMatchObject({ entry: { id: "new-id", weight: 205.5, body_fat_percent: 24 }, body_fat_carried_over: true, calorie_targets_updated: true });
  });

  it("keeps an older, back-filled measurement away from the calorie targets", async () => {
    const l = await see();
    const planned = logBody(l, { weight: 212, body_fat_percent: 26, date: "2026-10-01" }, "old");
    expect(planned.changes).toHaveLength(1);
    expect(planned.result).toMatchObject({ body_fat_carried_over: false, calorie_targets_updated: false });
  });

  it("stores a weight typed in kilograms in the account's pounds, keeping an unchanged reading exact", async () => {
    const l = await see({ preferences: { jp_g1_units: "kg" } });
    expect(logBody(l, { weight: 90 }, "n").changes[0]).toMatchObject({ row: { weight: 198.41603597 } });
    // 94.35 kg is how the app shows the saved 208 lb.
    expect(logBody(l, { weight: 94.35 }, "n").changes[0]).toMatchObject({ row: { weight: 208 } });
  });

  it("refuses body measurements that can't be right", async () => {
    const l = await see();
    for (const input of [
      { weight: 0 }, { weight: -5 }, { weight: Number.NaN }, { weight: 5000 }, { weight: "200" as never },
      { weight: 200, body_fat_percent: 90 }, { weight: 200, date: "2026-12-25" }, { weight: 200, date: "yesterday" },
    ]) expect(() => logBody(l, input, "n")).toThrow(Refusal);
    // One day of slack covers a lifter whose evening is already tomorrow in UTC.
    expect(() => logBody(l, { weight: 200, date: "2026-12-23" }, "n")).not.toThrow();
  });

  it("corrects and removes body log entries", async () => {
    const l = await see();
    const fix = editBody(l, { id: "b2", weight: 207 });
    expect(fix.changes).toEqual([
      { table: "body_log", op: "update", match: { id: "b2" }, values: { weight: 207 } },
      { table: "nutrition_settings", op: "upsert", row: expect.objectContaining({ weight: 207, id: uid }) },
    ]);
    expect(fix.result).toMatchObject({ before: { weight: 208 }, after: { weight: 207, body_fat_percent: 24 } });
    expect(editBody(l, { id: "b1", body_fat_percent: 26, date: "2026-11-02" }).changes).toEqual([
      { table: "body_log", op: "update", match: { id: "b1" }, values: { date: "2026-11-02", body_fat_percent: 26 } },
    ]);
    expect(removeBody(l, "b1").changes).toEqual([
      { table: "body_log", op: "update", match: { id: "b1" }, values: { deleted: true } },
    ]);
    expect(() => editBody(l, { id: "b1" })).toThrow(Refusal);
    expect(() => editBody(l, { id: "nope", weight: 200 })).toThrow(Refusal);
    expect(() => removeBody(l, "nope")).toThrow(Refusal);
  });

  it("changes only the working weight of a lift", async () => {
    const l = await see({
      cycle: { cycle_number: 2, week_number: 1, next_day: 2, is_deload: false },
      weights: weightRows({ bench_4: { working: 100, pr: 105, pr_status: "pending", fail_count: 1 } }),
    });
    const planned = setWorkingWeight(l, { lift: "bench_4", weight: 95 });
    expect(planned.changes).toEqual([
      { table: "exercise_weights", op: "update", match: { exercise_key: "bench_4", user_id: uid }, values: { working: 95 } },
    ]);
    expect(planned.result).toMatchObject({
      working_weight_before: 100, working_weight_now: 95, weight_to_use_next: 105,
      notes: ["The next workout still uses 105 lb: this cycle's goal weight comes first."],
    });
    expect(setWorkingWeight(await see(), { lift: "Bench 4", weight: 110 }).result).toEqual({
      lift: "bench_4", name: "Bench", weight_unit: "lb", working_weight_before: 100, working_weight_now: 110, weight_to_use_next: 110,
    });
  });

  it("adds a missing lift, and brings back one that was removed", async () => {
    const fresh = await see({ weights: [] });
    expect(setWorkingWeight(fresh, { lift: "squat_4", weight: 225 }).changes).toEqual([
      { table: "exercise_weights", op: "insert", row: { exercise_key: "squat_4", working: 225, pr: null, pr_status: null, fail_count: 0, user_id: uid } },
    ]);
    const cleared = await see({ weights: [{ exercise_key: "squat_4", working: 300, pr: 305, pr_status: "failed", fail_count: 1, deleted: true }] });
    expect(setWorkingWeight(cleared, { lift: "squat_4", weight: 225 }).changes).toEqual([
      { table: "exercise_weights", op: "update", match: { exercise_key: "squat_4", user_id: uid }, values: { working: 225, pr: null, pr_status: null, fail_count: 0, deleted: false } },
    ]);
  });

  it("says when the lifter's plates can't make a barbell weight", async () => {
    const l = await see();
    expect(setWorkingWeight(l, { lift: "bench_4", weight: 97.5 }).result.notes)
      .toEqual(["The plates saved in the app can't make 97.5 lb exactly. The closest load is 95 lb."]);
    // Dumbbells and machines aren't loaded from the rack.
    expect(setWorkingWeight(l, { lift: "curls_12", weight: 27.5 }).result).not.toHaveProperty("notes");
    for (const input of [{ lift: "bench_4", weight: -1 }, { lift: "bench_4", weight: 4000 }, { lift: "burpees", weight: 10 }]) {
      expect(() => setWorkingWeight(l, input)).toThrow(Refusal);
    }
  });

  it("sets the jump between cycle goals for compound lifts only", async () => {
    const l = await see();
    expect(setJump(l, { lift: "bench_4", jump: 2.5 })).toMatchObject({
      changes: [{ table: "increments", op: "update", match: { exercise_key: "bench_4", user_id: uid }, values: { increment: 2.5, deleted: false } }],
      result: { jump_before: 5, jump_now: 2.5 },
    });
    expect(setJump(l, { lift: "squat_4", jump: 10 }).changes).toEqual([
      { table: "increments", op: "insert", row: { exercise_key: "squat_4", increment: 10, user_id: uid } },
    ]);
    expect(() => setJump(l, { lift: "curls_12", jump: 5 })).toThrow(Refusal);
    expect(() => setJump(l, { lift: "bench_4", jump: 0 })).toThrow(Refusal);
  });

  it("updates nutrition details, and needs all of them the first time", async () => {
    const l = await see();
    const planned = setNutrition(l, { goal: "maintain", activity_level: "moderate" });
    expect(planned.changes).toEqual([{
      table: "nutrition_settings", op: "upsert",
      row: { age: 40, weight: 208, height: 74, sex: "male", activity_level: "moderate", goal: "maintain", id: uid, deleted: false },
    }]);
    const expected = calculateNutrition({ ...(account().nutrition as NutritionInput), activity_level: "moderate", goal: "maintain" }, "lb");
    expect(planned.result.now).toMatchObject({ goal: "maintain", daily_targets: { calories: expected.calories } });
    expect(planned.result.before).toMatchObject({ goal: "cut" });

    const metric = await see({ preferences: { jp_g1_units: "kg" } });
    expect(setNutrition(metric, { height: 180, body_weight: 90 }).changes[0]).toMatchObject({ row: { height: 70.86614173, weight: 198.41603597 } });

    const empty = await see({ nutrition: null });
    expect(() => setNutrition(empty, { goal: "bulk" })).toThrow(/Still missing: age, body_weight, height, sex, activity_level/);
    expect(setNutrition(empty, { age: 30, body_weight: 180, height: 70, sex: "female", activity_level: "light", goal: "bulk" }).changes[0])
      .toMatchObject({ row: { age: 30, weight: 180, height: 70, sex: "female", id: uid } });
    for (const input of [{}, { age: 30.5 }, { age: 0 }, { height: -1 }, { goal: "shred" as never }, { sex: "x" as never }]) {
      expect(() => setNutrition(l, input)).toThrow(Refusal);
    }
  });

  it("sets the default rest times", async () => {
    const l = await see({ preferences: { jp_g1_r_bench: 240 } });
    const planned = setRest(l, { compound_seconds: 150 });
    expect(planned.changes).toEqual([{ table: "profiles", op: "update", match: { id: uid }, values: { rest_timer_compound: 150 } }]);
    expect(planned.result).toEqual({
      before: { compound_seconds: 180, accessory_seconds: 90 },
      now: { compound_seconds: 150, accessory_seconds: 90 },
      note: "These lifts keep their own rest time, set in the app: bench.",
    });
    for (const input of [{}, { compound_seconds: -1 }, { accessory_seconds: 12.5 }, { compound_seconds: 6000 }]) {
      expect(() => setRest(l, input)).toThrow(Refusal);
    }
    expect(() => setRest(lWithout("profile"), { compound_seconds: 100 })).toThrow(Refusal);
  });

  it("moves the place in the program, with the lighter cycle following the cycle number", async () => {
    const l = await see();
    expect(setPosition(l, { week: 3, day: 5 })).toMatchObject({
      changes: [{ table: "cycle_state", op: "update", match: { id: uid }, values: { week_number: 3, next_day: 5 } }],
      result: { before: { cycle: 1, week: 2, day: 2 }, now: { cycle: 1, week: 3, day: 5, lighter_cycle: false } },
    });
    expect(setPosition(l, { cycle: 6 })).toMatchObject({
      changes: [{ values: { cycle_number: 6, is_deload: true } }],
      result: { now: { cycle: 6, week: 2, day: 2, lighter_cycle: true } },
    });
    for (const input of [{}, { day: 4 }, { week: 4 }, { cycle: 0 }, { week: 1.5 }]) {
      expect(() => setPosition(l, input)).toThrow(Refusal);
    }
  });

  it("holds the same lines as the app's Settings screen", async () => {
    const away = await see({ workouts: [done("a", "2026-11-20", 2, bench, 100, [4, 4, 4])] });
    expect(() => setPosition(away, { day: 3 })).toThrow(/Week 1, Day 1/);
    expect(setPosition(away, { cycle: 3 }).result.now).toMatchObject({ cycle: 3, week: 1, day: 1 });
    const busy = await see({ session: { started_at: "2026-12-22T14:00:00Z", day: 2, week: 2, cycle: 1, exercises: [] } });
    expect(() => setPosition(busy, { day: 3 })).toThrow(/in progress/);
    expect(() => setPosition(lWithout("cycle"), { day: 3 })).toThrow(/not set up/);
  });
});

// A lifter object for the cases where a whole table is missing.
function lWithout(table: "profile" | "cycle") {
  const base = account({ [table]: null });
  return {
    account: base, saved: null, cycle: null, returning: false, gym: { notes: {}, racks: {} as never },
  } as never as Awaited<ReturnType<typeof lifter>>;
}
