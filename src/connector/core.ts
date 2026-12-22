// What an assistant (Claude, through the Just Pull connector) can read and
// change in a lifter's account.
//
// Everything here is plain calculation over rows already fetched for the
// signed-in lifter, and every training rule comes from the same modules the
// phone app uses, so the two can't disagree. The server part
// (supabase/functions/mcp) only fetches rows, calls these functions and saves
// the changes they return.
//
// Weights go in and out in the units the lifter sees in the app. Saved rows
// keep the account's original unit, exactly as the app does.

import { syncGym } from "../gymBackup";
import { defaultGym, MAX_REST, type GymPreferences } from "../gymData";
import { restartCycle } from "../hooks/useCycleState";
import { calculateNutrition } from "../hooks/useNutrition";
import { estimateOneRepMax } from "../hooks/useOneRepMax";
import { computeLayoffReturn, type LayoffReturnState, type LoadFit } from "../layoffReturn";
import { liftRest } from "../liftRest";
import { measures, volume } from "../measures";
import {
  ALL_EXERCISE_KEYS, barbellKey, COMPOUND_KEYS, DAY_SEQUENCE, getProgramDay, movementKey, PROGRAM,
} from "../program";
import { recordCount } from "../records";
import { getTargetWeight, liftTarget, upcomingTargets, type LiftTarget } from "../targets";
import type {
  ActivityLevel, BodyLogInput, CurrentSessionData, CycleStateInput, ExerciseLog, ExerciseWeightInput, Goal,
  IncrementInput, NutritionInput, ProfileInput, ProgramExercise, TrainingDay, Units, WeekNumber, WorkoutLogInput,
} from "../types";
import { MS_PER_DAY, toDate, workoutSeconds } from "../utils/date";
import { createPlateCalculator, MAX_LOAD, nearestLoad } from "../utils/plates";
import { weeklyReport } from "../weeklyReport";

// ── What the server hands over ──────────────────────────────────────────────

type Removable = { deleted?: boolean | null };

export type Account = {
  uid: string;
  profile: (ProfileInput & Removable) | null;
  cycle: (CycleStateInput & Removable) | null;
  session: CurrentSessionData | null;
  // Removed rows are included for these two: a lift's row is unique per
  // account, so setting it again has to bring the old row back.
  weights: (ExerciseWeightInput & Removable)[];
  increments: (IncrementInput & Removable)[];
  workouts: (WorkoutLogInput & Removable)[];
  bodyLog: (BodyLogInput & { id: string; created_at?: string } & Removable)[];
  nutrition: (Partial<NutritionInput> & Removable) | null;
  // Display units, bar and plates, and per-lift rest times and notes.
  preferences: Record<string, unknown>;
};

// Something the lifter (or the assistant) can fix: said back to them as is.
export class Refusal extends Error {}

export type Change =
  | { table: "body_log"; op: "insert"; row: Record<string, unknown> }
  | { table: "exercise_weights" | "increments"; op: "insert"; row: Record<string, unknown> }
  | { table: "nutrition_settings"; op: "upsert"; row: Record<string, unknown> }
  | {
      table: "body_log" | "exercise_weights" | "increments" | "profiles" | "cycle_state";
      op: "update";
      match: Record<string, string>;
      values: Record<string, unknown>;
    };

export type Planned<T> = { changes: Change[]; result: T };

// ── The lifter as the app sees them ─────────────────────────────────────────

function dayIn(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(instant);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

// Same rule as workoutDay in utils/date, with the lifter's time zone named
// instead of read from the phone: older saves used the UTC day of completion.
function workoutDayIn(row: { date: string; completed_at: string | null }, timeZone: string): string {
  const instant = row.completed_at ? new Date(row.completed_at) : null;
  if (instant && Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === row.date) {
    return dayIn(instant, timeZone);
  }
  return row.date;
}

async function readGym(preferences: Record<string, unknown>): Promise<GymPreferences> {
  try {
    // With nothing pending this only reads and checks what is saved.
    return await syncGym(
      { read: async () => preferences, write: async () => {} },
      "", defaultGym(), [], new AbortController().signal,
    );
  } catch {
    return defaultGym();
  }
}

export type Lifter = {
  account: Account;
  timeZone: string;
  today: string;
  base: Units;
  units: Units;
  measure: ReturnType<typeof measures>;
  gym: GymPreferences;
  loadable: (shown: number) => number | null;
  fit: LoadFit;
  history: WorkoutLogInput[];
  weights: Record<string, ExerciseWeightInput>;
  increments: Record<string, IncrementInput>;
  saved: CycleStateInput | null;
  cycle: CycleStateInput | null;
  layoff: LayoffReturnState;
  returning: boolean;
};

export async function lifter(
  account: Account, options: { timeZone?: string; now?: Date } = {},
): Promise<Lifter> {
  const timeZone = options.timeZone?.trim() || "UTC";
  const now = options.now ?? new Date();
  let today: string;
  try {
    today = dayIn(now, timeZone);
  } catch {
    throw new Refusal(`"${timeZone}" is not a time zone name. Use one like America/New_York or Europe/Madrid.`);
  }

  const base: Units = account.profile?.units === "kg" ? "kg" : "lb";
  const gym = await readGym(account.preferences);
  const units = gym.units ?? base;
  const measure = measures(base, units);
  const calculate = createPlateCalculator(gym.racks[units], units);
  const loadable = (shown: number) => nearestLoad(calculate, shown);
  const fit: LoadFit = weight => {
    const load = loadable(measure.display(weight));
    return load == null ? null : measure.store(load);
  };

  const history = account.workouts
    .filter(w => w && !w.deleted)
    .map(w => ({ ...w, date: workoutDayIn(w, timeZone) }))
    .sort((a, b) => a.date.localeCompare(b.date) ||
      (new Date(a.completed_at ?? "").getTime() || 0) - (new Date(b.completed_at ?? "").getTime() || 0));

  const weights: Record<string, ExerciseWeightInput> = {};
  for (const row of account.weights) if (!row.deleted) weights[row.exercise_key] = row;
  const increments: Record<string, IncrementInput> = {};
  for (const row of account.increments) if (!row.deleted) increments[row.exercise_key] = row;

  const row = account.cycle && !account.cycle.deleted ? account.cycle : null;
  const saved = row && DAY_SEQUENCE.includes(row.next_day) && [1, 2, 3].includes(row.week_number) &&
    row.cycle_number > 0
    ? { cycle_number: row.cycle_number, week_number: row.week_number, next_day: row.next_day, is_deload: !!row.is_deload }
    : null;
  const layoff = computeLayoffReturn(history.map(w => w.date), toDate(today));
  // A workout already under way keeps the day it began with.
  const returning = !account.session && layoff.restart;
  const cycle = saved && returning ? restartCycle(saved) : saved;

  return {
    account, timeZone, today, base, units, measure, gym, loadable, fit,
    history, weights, increments, saved, cycle, layoff, returning,
  };
}

// ── Reading ─────────────────────────────────────────────────────────────────

const programLift = (key: string): ProgramExercise | undefined =>
  PROGRAM.flatMap(day => day.exercises).find(ex => ex.key === key);

const trainedDays = (key: string): TrainingDay[] =>
  PROGRAM.filter(day => day.exercises.some(ex => ex.key === key)).map(day => day.day);

function liftSets(l: Lifter, lift: ExerciseLog) {
  return l.measure.lift(lift).sets.map(set => ({
    weight: set.weight,
    reps: set.reps,
    ...(set.failed ? { missed: true } : {}),
    ...(set.is_pr ? { record: true } : {}),
  }));
}

function targetRow(l: Lifter, target: LiftTarget) {
  const { exercise } = target;
  const note = l.gym.notes[movementKey(exercise.key)];
  return {
    lift: exercise.key,
    name: exercise.name,
    sets: target.sets,
    reps: exercise.reps,
    // Accessories are logged as "12 or more": the last reps are open-ended.
    ...(exercise.type === "black" ? { reps_or_more: true } : {}),
    weight: target.weight,
    ...(exercise.key.startsWith("chinups") ? { weight_is_added_to_bodyweight: true } : {}),
    cue: target.cue,
    why: target.reason,
    rest_seconds: liftRest(l.gym, exercise, l.account.profile).seconds,
    ...(note ? { setup_note: note } : {}),
  };
}

function plan(l: Lifter, cycle: CycleStateInput) {
  return {
    cycle, weights: l.weights, history: l.history, units: l.units, base: l.base,
    factor: l.layoff.factor, fit: l.fit,
  };
}

function position(cycle: CycleStateInput) {
  return {
    cycle: cycle.cycle_number, week: cycle.week_number, day: cycle.next_day,
    lighter_cycle: cycle.is_deload,
  };
}

const logged = (row: WorkoutLogInput) => row.exercises.some(ex => ex.sets.length > 0);
const daysBetween = (from: string, to: string) =>
  Math.floor((toDate(to).getTime() - toDate(from).getTime()) / MS_PER_DAY);

export function status(l: Lifter) {
  const { account, cycle, layoff } = l;
  const done = l.history.filter(logged);
  const last = done[done.length - 1];
  const session = account.session;
  return {
    today: l.today,
    time_zone: l.timeZone,
    weight_unit: l.units,
    setup_finished: !!account.profile?.onboarding_complete && !!cycle,
    next_workout: cycle ? {
      ...position(cycle),
      lifts: getProgramDay(cycle.next_day).exercises.map(ex => targetRow(l, liftTarget(ex, plan(l, cycle)))),
    } : null,
    workout_in_progress: session ? {
      started_at: session.started_at,
      cycle: session.cycle, week: session.week, day: session.day,
      lifts: session.exercises.map(ex => ({ lift: ex.key, name: ex.name, sets_logged: liftSets(l, ex) })),
    } : null,
    last_workout: last ? {
      date: last.date, day: last.day, days_ago: daysBetween(last.date, l.today),
    } : null,
    workouts_logged: done.length,
    // Coming back after three or more weeks off: lighter weights for a few
    // weeks, and the first workout back starts again at week 1, day 1.
    easing_back: layoff.active ? {
      percent_of_usual_weight: Math.round(layoff.factor * 100),
      break_length: layoff.severity === "extended" ? "six weeks or more" : "three to six weeks",
      weeks_into_return: layoff.weeksIn,
      first_workout_back_restarts_at_week_1: l.returning,
    } : null,
    rest_seconds: {
      compound: account.profile?.rest_timer_compound ?? 180,
      accessory: account.profile?.rest_timer_accessory ?? 90,
    },
  };
}

export function upcoming(l: Lifter) {
  if (!l.cycle) return { weight_unit: l.units, workouts: [], note: "The program is not set up yet. Finish setup in the Just Pull app." };
  return {
    weight_unit: l.units,
    // Each lift appears once, at the next workout where it is due.
    workouts: upcomingTargets(plan(l, l.cycle), l.increments).map(day => ({
      ...position(day.cycle),
      lifts: day.lifts.map(target => targetRow(l, target)),
    })),
    ...(l.layoff.factor < 1 ? { note: "These weights use today's easing-back percentage." } : {}),
  };
}

function isDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDate(value).toISOString().slice(0, 10) === value;
}

function dayArgument(value: string | undefined, name: string) {
  if (value == null) return undefined;
  if (!isDay(value)) throw new Refusal(`${name} must be a calendar date written as YYYY-MM-DD.`);
  return value;
}

function workoutRow(l: Lifter, row: WorkoutLogInput) {
  const seconds = workoutSeconds(row);
  return {
    id: row.id,
    date: row.date,
    cycle: row.cycle, week: row.week, day: row.day,
    ...(seconds == null ? {} : { minutes: Math.round(seconds / 60) }),
    sets: row.exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
    volume: l.measure.display(volume(row.exercises)),
    records: recordCount(row),
    lifts: row.exercises.filter(ex => ex.sets.length > 0).map(ex => ({
      lift: ex.key, name: ex.name, target_reps: ex.reps,
      ...(ex.replaces ? { done_instead_of: ex.replaces } : {}),
      sets: liftSets(l, ex),
    })),
  };
}

export function workouts(l: Lifter, query: { limit?: number; from?: string; to?: string } = {}) {
  const from = dayArgument(query.from, "from");
  const to = dayArgument(query.to, "to");
  const limit = Math.max(1, Math.min(50, Math.trunc(query.limit ?? 10)));
  const matching = l.history.filter(row => logged(row) && (!from || row.date >= from) && (!to || row.date <= to)).reverse();
  return {
    weight_unit: l.units,
    total: matching.length,
    shown: Math.min(limit, matching.length),
    // Newest first.
    workouts: matching.slice(0, limit).map(row => workoutRow(l, row)),
  };
}

type Performance = { date: string; lift: string; cycle: number; week: number; day: TrainingDay; log: ExerciseLog };

function performances(l: Lifter, keys: string[]): Performance[] {
  const found: Performance[] = [];
  for (const row of l.history) {
    for (const log of row.exercises) {
      if (keys.includes(log.key) && log.sets.length > 0) {
        found.push({ date: row.date, lift: log.key, cycle: row.cycle, week: row.week, day: row.day, log });
      }
    }
  }
  return found;
}

// The heaviest weight held for the target reps on a set that was not missed.
function heaviest(l: Lifter, log: ExerciseLog) {
  const good = log.sets.filter(set => !set.failed && set.reps >= log.reps && set.reps > 0);
  return good.length ? l.measure.display(Math.max(...good.map(set => set.weight))) : null;
}

function strength(l: Lifter, log: ExerciseLog) {
  return Math.max(0, ...l.measure.lift(log).sets.map(set => estimateOneRepMax(set.weight, set.reps)));
}

export function lifts(l: Lifter) {
  const { cycle } = l;
  const rows = ALL_EXERCISE_KEYS.map(key => {
    const exercise = programLift(key)!;
    const row = l.weights[key];
    const done = performances(l, [key]);
    const latest = done[done.length - 1];
    const tracksGoal = (COMPOUND_KEYS as readonly string[]).includes(key);
    const note = l.gym.notes[movementKey(key)];
    return {
      lift: key,
      name: exercise.name,
      reps: exercise.reps,
      kind: exercise.type === "black" ? "accessory" : exercise.type === "blue" ? "heavy compound" : "compound",
      trained_on_days: trainedDays(key),
      working_weight: row ? l.measure.display(row.working) : null,
      weight_to_use_next: row && cycle
        ? l.measure.display(getTargetWeight(key, l.weights, cycle, l.layoff.factor, l.fit)) : null,
      ...(tracksGoal ? {
        // From cycle 2 on, each cycle tries a heavier goal weight. Reaching
        // it on every set makes it the next working weight.
        cycle_goal: row?.pr == null ? null : {
          weight: l.measure.display(row.pr),
          state: row.pr_status === "succeeded" ? "reached" : row.pr_status === "failed" ? "missed" : "not attempted yet",
          cycles_missed_in_a_row: row.fail_count ?? 0,
        },
        jump_per_cycle: l.measure.display(l.increments[key]?.increment ?? 5),
      } : {}),
      best_estimated_one_rep_max: Math.max(0, ...done.map(p => strength(l, p.log))) || null,
      last_done: latest ? { date: latest.date, sets: liftSets(l, latest.log) } : null,
      rest_seconds: liftRest(l.gym, exercise, l.account.profile).seconds,
      ...(note ? { setup_note: note } : {}),
    };
  });
  return {
    weight_unit: l.units,
    ...(l.layoff.factor < 1 ? { note: `weight_to_use_next is ${Math.round(l.layoff.factor * 100)}% of the usual target while easing back from a break.` } : {}),
    lifts: rows,
  };
}

function liftKeys(l: Lifter, name: string): string[] {
  const wanted = name.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const known = new Set<string>([...ALL_EXERCISE_KEYS, ...l.history.flatMap(row => row.exercises.map(ex => ex.key))]);
  if (known.has(wanted)) return [wanted];
  const sameMovement = [...known].filter(key => movementKey(key) === wanted);
  if (sameMovement.length) return sameMovement;
  throw new Refusal(`No lift called "${name}". Use a lift id from list_lifts, such as bench_4, or a movement such as bench.`);
}

export function liftProgress(l: Lifter, query: { lift: string; limit?: number }) {
  const keys = liftKeys(l, query.lift);
  const limit = Math.max(1, Math.min(60, Math.trunc(query.limit ?? 12)));
  const done = performances(l, keys);
  const sessions = done.map(p => ({
    date: p.date, lift: p.lift, cycle: p.cycle, week: p.week, day: p.day,
    sets: liftSets(l, p.log),
    heaviest_completed: heaviest(l, p.log),
    estimated_one_rep_max: strength(l, p.log) || null,
  }));
  const first = sessions[0], last = sessions[sessions.length - 1];
  const change = first?.estimated_one_rep_max != null && last?.estimated_one_rep_max != null && sessions.length > 1
    ? Number((last.estimated_one_rep_max - first.estimated_one_rep_max).toFixed(2)) : null;
  return {
    weight_unit: l.units,
    lifts: keys,
    times_done: sessions.length,
    best_estimated_one_rep_max: Math.max(0, ...sessions.map(s => s.estimated_one_rep_max ?? 0)) || null,
    heaviest_completed: Math.max(0, ...sessions.map(s => s.heaviest_completed ?? 0)) || null,
    estimated_one_rep_max_change_since_first: change,
    // Newest first.
    sessions: sessions.reverse().slice(0, limit),
  };
}

type BodyEntry = Account["bodyLog"][number];

function bodyEntries(l: Lifter): BodyEntry[] {
  return l.account.bodyLog.filter(entry => entry && !entry.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.created_at ?? "").localeCompare(b.created_at ?? ""));
}

function bodyRow(l: Lifter, entry: BodyEntry) {
  const weight = l.measure.display(Number(entry.weight));
  // The app saves 0 when body fat is left blank.
  const fat = Number(entry.body_fat_percent) > 0 ? Number(entry.body_fat_percent) : null;
  return {
    id: entry.id,
    date: entry.date,
    weight,
    body_fat_percent: fat,
    lean_mass: fat == null ? null : Number((weight * (1 - fat / 100)).toFixed(1)),
  };
}

export function body(l: Lifter, query: { limit?: number } = {}) {
  const limit = Math.max(1, Math.min(200, Math.trunc(query.limit ?? 30)));
  const all = bodyEntries(l).map(entry => bodyRow(l, entry));
  const shown = all.slice(-limit);
  const first = shown[0], last = shown[shown.length - 1];
  return {
    weight_unit: l.units,
    total: all.length,
    latest: last ?? null,
    change_over_entries_shown: shown.length > 1 ? {
      from: first.date, to: last.date,
      weight: Number((last.weight - first.weight).toFixed(2)),
      body_fat_percent: first.body_fat_percent != null && last.body_fat_percent != null
        ? Number((last.body_fat_percent - first.body_fat_percent).toFixed(2)) : null,
    } : null,
    // Newest first.
    entries: [...shown].reverse(),
  };
}

const ACTIVITY: ActivityLevel[] = ["sedentary", "light", "moderate", "active", "very_active"];
const GOALS: Goal[] = ["bulk", "cut", "maintain"];

function complete(n: Partial<NutritionInput> | null | undefined): n is NutritionInput {
  return !!n && Number(n.age) > 0 && Number(n.weight) > 0 && Number(n.height) > 0 &&
    (n.sex === "male" || n.sex === "female") && ACTIVITY.includes(n.activity_level as ActivityLevel) &&
    GOALS.includes(n.goal as Goal);
}

function nutritionView(l: Lifter, n: Partial<NutritionInput> | null) {
  if (!n) return { set_up: false as const, note: "No nutrition details are saved yet." };
  const targets = complete(n) ? calculateNutrition(n, l.base) : null;
  return {
    set_up: true as const,
    age: n.age ?? null,
    body_weight: n.weight == null ? null : l.measure.display(Number(n.weight)),
    weight_unit: l.units,
    height: n.height == null ? null : l.measure.height.display(Number(n.height)),
    height_unit: l.units === "lb" ? "in" : "cm",
    sex: n.sex ?? null,
    activity_level: n.activity_level ?? null,
    goal: n.goal ?? null,
    daily_targets: targets ? {
      calories: targets.calories, protein_grams: targets.protein, fat_grams: targets.fat, carb_grams: targets.carbs,
    } : null,
  };
}

export function nutrition(l: Lifter) {
  const saved = l.account.nutrition;
  return nutritionView(l, saved && !saved.deleted ? saved : null);
}

export function week(l: Lifter, weeksAgo = 0) {
  const report = weeklyReport(l.history, l.today, weeksAgo);
  const show = (total: typeof report.current) => ({
    workouts: total.sessions,
    sets: total.sets,
    reps: total.reps,
    volume: l.measure.display(total.volume),
    records: total.records,
  });
  return {
    weight_unit: l.units,
    week: { from: report.start, to: report.end, counted_through: report.through },
    workouts_planned_per_week: report.goal,
    days_trained: report.days.filter(day => day.trained).map(day => day.date),
    this_week: show(report.current),
    // The same days of the week before, for a like-for-like comparison.
    week_before: { from: report.priorStart, to: report.priorThrough, ...show(report.previous) },
    // Heaviest weight completed for the target reps on each compound lift.
    top_sets: report.strength.map(lift => ({
      lift: lift.key, name: lift.name, reps: lift.reps,
      weight: l.measure.display(lift.weight),
      change_from_week_before: lift.delta == null ? null : l.measure.display(lift.delta),
    })),
    has_earlier_weeks: report.canGoBack,
  };
}

export function program() {
  return {
    name: "Lvysaur Intermediate Aesthetic Routine",
    schedule: "Five workouts a week, called day 1, 2, 3, 5 and 6, repeated for three weeks. Three weeks make one cycle.",
    sets: "Sets go up through the cycle: the list for each lift is the number of sets in week 1, 2 and 3.",
    lighter_cycle: "Every sixth cycle is a lighter one: two fewer sets of everything, at the same weights.",
    progression: "From cycle 2 on, each compound lift tries a heavier goal weight. Reaching it on every set makes it the working weight for the next cycle. A missed goal repeats the working weight, and missing two cycles in a row lowers it by 10%.",
    after_a_break: "After three weeks or more away, the first workout back restarts the cycle at week 1, day 1, and weights start lower (80% after three to six weeks, 60% after six weeks or more) and return to normal over the following weeks.",
    days: PROGRAM.map(day => ({
      day: day.day,
      lifts: day.exercises.map(ex => ({
        lift: ex.key, name: ex.name, reps: ex.reps,
        kind: ex.type === "black" ? "accessory" : ex.type === "blue" ? "heavy compound" : "compound",
        sets_by_week: ex.sets,
      })),
    })),
  };
}

// ── Changing ────────────────────────────────────────────────────────────────

function amount(value: unknown, name: string, limits: { min?: number; above?: number; max: number }) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Refusal(`${name} must be a number.`);
  if (limits.above != null && value <= limits.above) throw new Refusal(`${name} must be more than ${limits.above}.`);
  if (limits.min != null && value < limits.min) throw new Refusal(`${name} can't be less than ${limits.min}.`);
  if (value > limits.max) throw new Refusal(`${name} can't be more than ${limits.max}.`);
  return value;
}

function whole(value: unknown, name: string, min: number, max: number) {
  const number = amount(value, name, { min, max });
  if (!Number.isInteger(number)) throw new Refusal(`${name} must be a whole number.`);
  return number;
}

function programKey(l: Lifter, name: string, allowed: readonly string[], what: string) {
  const key = name.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!allowed.includes(key)) {
    throw new Refusal(`"${name}" is not ${what}. Use a lift id from list_lifts, such as bench_4.`);
  }
  return key;
}

// The newest body weight also feeds the calorie targets, as it does in the app.
function nutritionWeight(l: Lifter, weight: number): Change[] {
  const saved = l.account.nutrition;
  if (!saved || saved.deleted || !saved.age || !saved.height) return [];
  return [{ table: "nutrition_settings", op: "upsert", row: { ...nutritionRow(saved), weight, id: l.account.uid } }];
}

function nutritionRow(n: Partial<NutritionInput>) {
  return { age: n.age, weight: n.weight, height: n.height, sex: n.sex, activity_level: n.activity_level, goal: n.goal };
}

function bodyNumbers(l: Lifter, input: { weight?: number; body_fat_percent?: number; date?: string }) {
  const date = dayArgument(input.date, "date");
  if (date && daysBetween(l.today, date) > 1) throw new Refusal("date can't be in the future.");
  return {
    date,
    weight: input.weight == null ? undefined : amount(input.weight, "weight", { above: 0, max: 1500 }),
    fat: input.body_fat_percent == null ? undefined
      : amount(input.body_fat_percent, "body_fat_percent", { min: 0, max: 75 }),
  };
}

export function logBody(
  l: Lifter, input: { weight: number; body_fat_percent?: number; date?: string }, id: string,
): Planned<{ entry: ReturnType<typeof bodyRow>; body_fat_carried_over: boolean; calorie_targets_updated: boolean }> {
  const { date, weight, fat } = bodyNumbers(l, input);
  if (weight == null) throw new Refusal("weight is required.");
  const entries = bodyEntries(l);
  const latest = entries[entries.length - 1];
  const day = date ?? l.today;
  const row = {
    id,
    date: day,
    weight: l.measure.store(weight, latest ? Number(latest.weight) : undefined),
    // The app's form starts from the last reading, so an unchanged body fat carries over.
    body_fat_percent: fat ?? (latest ? Number(latest.body_fat_percent) : 0),
    user_id: l.account.uid,
  };
  const newest = !latest || day >= latest.date;
  const sync = newest ? nutritionWeight(l, row.weight) : [];
  return {
    changes: [{ table: "body_log", op: "insert", row }, ...sync],
    result: {
      entry: bodyRow(l, row),
      body_fat_carried_over: fat == null && !!latest,
      calorie_targets_updated: sync.length > 0,
    },
  };
}

function bodyEntry(l: Lifter, id: string) {
  const entries = bodyEntries(l);
  const entry = entries.find(e => e.id === id);
  if (!entry) throw new Refusal("No body log entry has that id. Use get_body_log to see the entries and their ids.");
  return { entry, newest: entries[entries.length - 1].id === id };
}

export function editBody(
  l: Lifter, input: { id: string; weight?: number; body_fat_percent?: number; date?: string },
): Planned<{ before: ReturnType<typeof bodyRow>; after: ReturnType<typeof bodyRow>; calorie_targets_updated: boolean }> {
  const { entry, newest } = bodyEntry(l, input.id);
  const { date, weight, fat } = bodyNumbers(l, input);
  if (date == null && weight == null && fat == null) {
    throw new Refusal("Give at least one of weight, body_fat_percent or date to change.");
  }
  const values: Record<string, unknown> = {};
  if (date != null) values.date = date;
  if (weight != null) values.weight = l.measure.store(weight, Number(entry.weight));
  if (fat != null) values.body_fat_percent = fat;
  const after = { ...entry, ...values } as BodyEntry;
  const sync = newest && weight != null ? nutritionWeight(l, Number(after.weight)) : [];
  return {
    changes: [{ table: "body_log", op: "update", match: { id: entry.id }, values }, ...sync],
    result: { before: bodyRow(l, entry), after: bodyRow(l, after), calorie_targets_updated: sync.length > 0 },
  };
}

export function removeBody(l: Lifter, id: string): Planned<{ removed: ReturnType<typeof bodyRow> }> {
  const { entry } = bodyEntry(l, id);
  return {
    // The app removes rows by marking them, so every device hears about it.
    changes: [{ table: "body_log", op: "update", match: { id: entry.id }, values: { deleted: true } }],
    result: { removed: bodyRow(l, entry) },
  };
}

export function setWorkingWeight(l: Lifter, input: { lift: string; weight: number }) {
  const key = programKey(l, input.lift, ALL_EXERCISE_KEYS, "a lift in the program");
  const shown = amount(input.weight, "weight", { min: 0, max: MAX_LOAD });
  const before = l.weights[key];
  const old = l.account.weights.find(row => row.exercise_key === key);
  const working = l.measure.store(shown, before?.working);
  const match = { exercise_key: key, user_id: l.account.uid };
  // Only the working weight changes: the cycle goal and its history stay.
  const next: ExerciseWeightInput = before
    ? { ...before, working }
    : { exercise_key: key, working, pr: null, pr_status: null, fail_count: 0 };
  const changes: Change[] = before
    ? [{ table: "exercise_weights", op: "update", match, values: { working } }]
    : old
      ? [{ table: "exercise_weights", op: "update", match, values: { working, pr: null, pr_status: null, fail_count: 0, deleted: false } }]
      : [{ table: "exercise_weights", op: "insert", row: { ...next, user_id: l.account.uid } }];

  const target = l.cycle
    ? l.measure.display(getTargetWeight(key, { ...l.weights, [key]: next }, l.cycle, l.layoff.factor, l.fit)) : null;
  const nearest = barbellKey(key) && shown > 0 ? l.loadable(shown) : shown;
  const notes: string[] = [];
  if (target != null && target !== shown) {
    notes.push(l.layoff.factor < 1
      ? `The next workout still uses ${target} ${l.units}: weights are eased back after a break.`
      : `The next workout still uses ${target} ${l.units}: this cycle's goal weight comes first.`);
  }
  if (nearest !== shown) {
    notes.push(nearest == null
      ? `The plates saved in the app can't make ${shown} ${l.units}.`
      : `The plates saved in the app can't make ${shown} ${l.units} exactly. The closest load is ${nearest} ${l.units}.`);
  }
  return {
    changes,
    result: {
      lift: key,
      name: programLift(key)!.name,
      weight_unit: l.units,
      working_weight_before: before ? l.measure.display(before.working) : null,
      working_weight_now: l.measure.display(working),
      weight_to_use_next: target,
      ...(notes.length ? { notes } : {}),
    },
  } satisfies Planned<unknown>;
}

export function setJump(l: Lifter, input: { lift: string; jump: number }) {
  const key = programKey(l, input.lift, COMPOUND_KEYS, "a compound lift (accessories have no cycle goal)");
  const shown = amount(input.jump, "jump", { above: 0, max: 100 });
  const before = l.increments[key];
  const old = l.account.increments.find(row => row.exercise_key === key);
  const increment = l.measure.store(shown, before?.increment);
  const match = { exercise_key: key, user_id: l.account.uid };
  const changes: Change[] = old
    ? [{ table: "increments", op: "update", match, values: { increment, deleted: false } }]
    : [{ table: "increments", op: "insert", row: { exercise_key: key, increment, user_id: l.account.uid } }];
  return {
    changes,
    result: {
      lift: key,
      name: programLift(key)!.name,
      weight_unit: l.units,
      jump_before: l.measure.display(before?.increment ?? 5),
      jump_now: l.measure.display(increment),
      note: "The new jump is used the next time a cycle goal is set, when the next cycle begins.",
    },
  } satisfies Planned<unknown>;
}

export type NutritionEdit = {
  age?: number; height?: number; body_weight?: number;
  sex?: "male" | "female"; activity_level?: ActivityLevel; goal?: Goal;
};

export function setNutrition(l: Lifter, input: NutritionEdit) {
  const current = l.account.nutrition && !l.account.nutrition.deleted ? l.account.nutrition : null;
  const next: Partial<NutritionInput> = current ? nutritionRow(current) : {};
  if (input.age != null) next.age = whole(input.age, "age", 1, 120);
  if (input.body_weight != null) {
    next.weight = l.measure.store(amount(input.body_weight, "body_weight", { above: 0, max: 1500 }),
      current?.weight == null ? undefined : Number(current.weight));
  }
  if (input.height != null) {
    next.height = l.measure.height.store(amount(input.height, "height", { above: 0, max: 300 }),
      current?.height == null ? undefined : Number(current.height));
  }
  if (input.sex != null) {
    if (input.sex !== "male" && input.sex !== "female") throw new Refusal("sex must be male or female: the calorie formula has only those two.");
    next.sex = input.sex;
  }
  if (input.activity_level != null) {
    if (!ACTIVITY.includes(input.activity_level)) throw new Refusal(`activity_level must be one of: ${ACTIVITY.join(", ")}.`);
    next.activity_level = input.activity_level;
  }
  if (input.goal != null) {
    if (!GOALS.includes(input.goal)) throw new Refusal(`goal must be one of: ${GOALS.join(", ")}.`);
    next.goal = input.goal;
  }
  if (!Object.values(input).some(value => value != null)) throw new Refusal("Give at least one detail to change.");
  if (!complete(next)) {
    const names: Record<keyof NutritionInput, string> = {
      age: "age", weight: "body_weight", height: "height", sex: "sex", activity_level: "activity_level", goal: "goal",
    };
    const missing = (Object.keys(names) as (keyof NutritionInput)[]).filter(field => next[field] == null);
    throw new Refusal(`Nutrition is not set up yet, so every detail is needed the first time. Still missing: ${missing.map(f => names[f]).join(", ")}.`);
  }
  return {
    changes: [{ table: "nutrition_settings", op: "upsert", row: { ...next, id: l.account.uid, deleted: false } }],
    result: { before: nutritionView(l, current), now: nutritionView(l, next) },
  } satisfies Planned<unknown>;
}

export function setRest(l: Lifter, input: { compound_seconds?: number; accessory_seconds?: number }) {
  const profile = l.account.profile;
  if (!profile || profile.deleted) throw new Refusal("This account has no profile yet. Finish setup in the Just Pull app first.");
  const values: Record<string, unknown> = {};
  if (input.compound_seconds != null) values.rest_timer_compound = whole(input.compound_seconds, "compound_seconds", 0, MAX_REST);
  if (input.accessory_seconds != null) values.rest_timer_accessory = whole(input.accessory_seconds, "accessory_seconds", 0, MAX_REST);
  if (!Object.keys(values).length) throw new Refusal("Give compound_seconds, accessory_seconds or both.");
  const custom = Object.keys(l.gym.rests ?? {});
  return {
    changes: [{ table: "profiles", op: "update", match: { id: l.account.uid }, values }],
    result: {
      before: { compound_seconds: profile.rest_timer_compound, accessory_seconds: profile.rest_timer_accessory },
      now: {
        compound_seconds: (values.rest_timer_compound as number | undefined) ?? profile.rest_timer_compound,
        accessory_seconds: (values.rest_timer_accessory as number | undefined) ?? profile.rest_timer_accessory,
      },
      ...(custom.length ? { note: `These lifts keep their own rest time, set in the app: ${custom.join(", ")}.` } : {}),
    },
  } satisfies Planned<unknown>;
}

export function setPosition(l: Lifter, input: { cycle?: number; week?: number; day?: number }) {
  const saved = l.saved;
  if (!saved) throw new Refusal("The program is not set up yet. Finish setup in the Just Pull app first.");
  if (l.account.session) throw new Refusal("A workout is in progress. Finish or discard it in the app, then change the position.");
  if (input.cycle == null && input.week == null && input.day == null) throw new Refusal("Give cycle, week, day or any mix of them.");
  if (l.returning && (input.week != null || input.day != null)) {
    // The app's Settings screen holds the same line.
    throw new Refusal("After 3 or more weeks off, the next workout is Week 1, Day 1. The week and day can be changed once that workout is saved.");
  }
  const values: Partial<CycleStateInput> = {};
  if (input.cycle != null) {
    values.cycle_number = whole(input.cycle, "cycle", 1, 999);
    // Same rule the app applies when a cycle rolls over.
    values.is_deload = values.cycle_number % 6 === 0;
  }
  if (input.week != null) values.week_number = whole(input.week, "week", 1, 3) as WeekNumber;
  if (input.day != null) {
    if (!DAY_SEQUENCE.includes(input.day as TrainingDay)) throw new Refusal("day must be 1, 2, 3, 5 or 6.");
    values.next_day = input.day as TrainingDay;
  }
  const next = { ...saved, ...values };
  return {
    changes: [{ table: "cycle_state", op: "update", match: { id: l.account.uid }, values }],
    result: {
      before: position(l.cycle ?? saved),
      now: position(l.returning ? restartCycle(next) : next),
      ...(values.cycle_number != null && values.cycle_number !== saved.cycle_number
        ? { note: "Working weights and cycle goals are unchanged. New goals are set when a cycle finishes in the app." } : {}),
    },
  } satisfies Planned<unknown>;
}
