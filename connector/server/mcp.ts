// The Just Pull connector.
//
// An assistant (Claude, and through it Duet) calls this address to read a
// lifter's training and change a few of their numbers. It only ever works
// with a pass the lifter approved at /oauth/consent, and the database checks
// that pass on every row, so one lifter can never reach another's data.
//
// This file is deliberately thin: it checks the pass, fetches the lifter's
// rows, and hands them to src/connector/core.ts, which holds every rule and
// shares them with the phone app.

import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { pipeline } from "@supabase/middleware";
import { fromSupabaseUrl, withOAuthProtectedResource, withSupabase } from "@supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import * as core from "../../src/connector/core";

// Both are public by design: the key only names the project.
const SUPABASE_URL = "https://glfkmzquaysedgdwtioe.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_nM3hkzLSip4LgVpS9rRyDQ_jhUHl40S";

// Where assistants reach this connector on the site.
const PATH = "/mcp";
const METADATA = `${PATH}/oauth-protected-resource`;

const INSTRUCTIONS = [
  "Just Pull is a weightlifting log for one fixed program, the Lvysaur Intermediate Aesthetic Routine: five workouts a week (days 1, 2, 3, 5, 6) in three-week cycles.",
  "Start with get_training_status. It gives today's position in the program, the next workout with weights, and whether the lifter is easing back after a break.",
  "Every weight is in the unit named by weight_unit in each reply. Give weights back in that same unit.",
  "Pass time_zone (for example America/New_York) whenever you know it, so 'today' and workout dates match the lifter's calendar.",
  "Lifts have ids such as bench_4 and bench_8: the movement and its target reps. list_lifts shows them all.",
  "Workouts themselves are logged in the phone app while lifting. This connector reads them but does not log sets.",
  "Before changing anything, be sure the lifter asked for that change, and tell them what was saved.",
].join(" ");

const timeZone = z.string().optional().describe(
  "The lifter's time zone as an IANA name, such as America/New_York. Decides what 'today' is and which calendar day each workout fell on. Leave out to use UTC.",
);

type Database = SupabaseClient;
type Reply = { content: { type: "text"; text: string }[]; isError?: boolean };

const say = (value: unknown): Reply => ({ content: [{ type: "text", text: JSON.stringify(value) }] });
const refuse = (text: string): Reply => ({ content: [{ type: "text", text }], isError: true });

async function rows<T>(query: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T | null> {
  const { data, error } = await query;
  if (error) throw new Error(`Reading ${what} failed: ${error.message}`);
  return data;
}

async function load(db: Database, uid: string, preferences: Record<string, unknown>): Promise<core.Account> {
  const mine = (table: string, columns: string) => db.from(table).select(columns).eq("id", uid).eq("deleted", false).maybeSingle();
  const list = (table: string, columns: string) => db.from(table).select(columns).eq("user_id", uid);
  const [profile, cycle, session, weights, increments, workouts, bodyLog, nutrition] = await Promise.all([
    rows(mine("profiles", "units,rest_timer_compound,rest_timer_accessory,onboarding_complete"), "the profile"),
    rows(mine("cycle_state", "cycle_number,week_number,next_day,is_deload"), "the program position"),
    rows(mine("current_session", "data"), "the workout in progress"),
    rows(list("exercise_weights", "exercise_key,working,pr,pr_status,fail_count,deleted"), "lift weights"),
    rows(list("increments", "exercise_key,increment,deleted"), "lift jumps"),
    rows(list("workouts", "id,date,day,week,cycle,exercises,completed_at").eq("deleted", false)
      .order("date", { ascending: false }).limit(3000), "workouts"),
    rows(list("body_log", "id,date,weight,body_fat_percent,created_at").eq("deleted", false)
      .order("date", { ascending: false }).limit(3000), "the body log"),
    rows(mine("nutrition_settings", "age,weight,height,sex,activity_level,goal"), "nutrition details"),
  ]);
  return {
    uid,
    preferences,
    profile: profile as core.Account["profile"],
    cycle: cycle as core.Account["cycle"],
    session: ((session as { data?: unknown } | null)?.data ?? null) as core.Account["session"],
    weights: (weights ?? []) as unknown as core.Account["weights"],
    increments: (increments ?? []) as unknown as core.Account["increments"],
    workouts: (workouts ?? []) as unknown as core.Account["workouts"],
    bodyLog: (bodyLog ?? []) as unknown as core.Account["bodyLog"],
    nutrition: nutrition as core.Account["nutrition"],
  };
}

// Saves each change and insists that a row really was written: the database
// answers "fine, nothing changed" when its rules quietly turn a write away.
async function save(db: Database, changes: core.Change[]) {
  for (const change of changes) {
    let query;
    if (change.op === "insert") {
      query = db.from(change.table).insert(change.row).select("id");
    } else if (change.op === "upsert") {
      query = db.from(change.table).upsert(change.row, { onConflict: "id" }).select("id");
    } else {
      let update = db.from(change.table).update(change.values);
      for (const [column, value] of Object.entries(change.match)) update = update.eq(column, value);
      query = update.select("id");
    }
    const { data, error } = await query;
    if (error) throw new Error(`Saving to ${change.table} failed: ${error.message}`);
    if (!data?.length) throw new Error(`Saving to ${change.table} changed nothing`);
  }
}

type Session = { db: Database; uid: string; preferences: () => Promise<Record<string, unknown>> };

function connector({ db, uid, preferences }: Session) {
  const server = new McpServer({ name: "just-pull", title: "Just Pull", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  const see = async (zone?: string) => core.lifter(await load(db, uid, await preferences()), { timeZone: zone });

  async function answer(name: string, work: () => Promise<unknown>): Promise<Reply> {
    try {
      return say(await work());
    } catch (error) {
      if (error instanceof core.Refusal) return refuse(error.message);
      console.error(`Tool ${name} failed`, error);
      return refuse("Just Pull couldn't do that just now. Nothing was changed by this step. Try again in a moment.");
    }
  }

  type Shape = Record<string, z.ZodType>;
  type About = { title: string; description: string };

  function reads<S extends Shape>(
    name: string, about: About, shape: S,
    run: (lifter: core.Lifter, input: z.infer<z.ZodObject<S>>) => unknown,
  ) {
    const inputSchema = z.object({ ...shape, time_zone: timeZone });
    server.registerTool(name, {
      ...about, inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, async input => answer(name, async () => {
      const args = input as z.infer<z.ZodObject<S>> & { time_zone?: string };
      return run(await see(args.time_zone), args);
    }));
  }

  function changes<S extends Shape>(
    name: string, about: About & { removes?: boolean; repeatable?: boolean }, shape: S,
    // A reply may not carry its own `saved`: the line below adds it.
    plan: (lifter: core.Lifter, input: z.infer<z.ZodObject<S>>) => core.Planned<Record<string, unknown> & { saved?: never }>,
  ) {
    const { removes = false, repeatable = true, ...described } = about;
    const inputSchema = z.object({ ...shape, time_zone: timeZone });
    server.registerTool(name, {
      ...described, inputSchema,
      annotations: { readOnlyHint: false, destructiveHint: removes, idempotentHint: repeatable, openWorldHint: false },
    }, async input => answer(name, async () => {
      const args = input as z.infer<z.ZodObject<S>> & { time_zone?: string };
      const planned = plan(await see(args.time_zone), args);
      await save(db, planned.changes);
      return { saved: true, ...planned.result };
    }));
  }

  // ── Reading ──

  reads("get_training_status", {
    title: "Training status and next workout",
    description: "Where the lifter is in the program today: cycle, week and day, the next workout with sets, reps, weights and the reason for each weight, any workout in progress, the last workout, and whether weights are eased back after a break. Call this first.",
  }, {}, lifter => core.status(lifter));

  reads("get_upcoming_workouts", {
    title: "Next five workouts",
    description: "The next five workouts with target weights. Each lift is shown once, at the next workout where it is due.",
  }, {}, lifter => core.upcoming(lifter));

  reads("list_workouts", {
    title: "Workout history",
    description: "Logged workouts, newest first, with every set (weight, reps, missed sets, records), total volume and duration.",
  }, {
    limit: z.number().optional().describe("How many workouts to return. Default 10, at most 50."),
    from: z.string().optional().describe("Only workouts on or after this date, YYYY-MM-DD."),
    to: z.string().optional().describe("Only workouts on or before this date, YYYY-MM-DD."),
  }, (lifter, input) => core.workouts(lifter, input));

  reads("list_lifts", {
    title: "All lifts and their weights",
    description: "Every lift in the program with its id, working weight, the weight to use next, this cycle's goal weight and whether it was reached, the jump per cycle, best estimated one-rep max, when it was last done, rest time and any setup note.",
  }, {}, lifter => core.lifts(lifter));

  reads("get_lift_progress", {
    title: "Progress on one lift",
    description: "The history of one lift, newest first: each time it was done, the sets, the heaviest weight completed and the estimated one-rep max. Use it to answer how a lift is progressing.",
  }, {
    lift: z.string().describe("A lift id such as bench_4, or a movement such as bench to include every rep range of it."),
    limit: z.number().optional().describe("How many sessions to return. Default 12, at most 60."),
  }, (lifter, input) => core.liftProgress(lifter, input));

  reads("get_body_log", {
    title: "Body weight and body fat log",
    description: "Body weight and body fat readings, newest first, with lean mass and the change over the readings shown. Each reading has an id for correcting or removing it.",
  }, {
    limit: z.number().optional().describe("How many readings to return. Default 30, at most 200."),
  }, (lifter, input) => core.body(lifter, input));

  reads("get_nutrition", {
    title: "Nutrition details and daily targets",
    description: "The lifter's saved age, height, body weight, sex, activity level and goal, and the daily calorie, protein, fat and carbohydrate targets the app works out from them.",
  }, {}, lifter => core.nutrition(lifter));

  reads("get_weekly_report", {
    title: "Weekly training summary",
    description: "One training week, Monday to Sunday: workouts done against the five planned, sets, reps, volume, records, days trained, top sets per lift, and the same days of the week before for comparison.",
  }, {
    weeks_ago: z.number().optional().describe("0 for the current week (default), 1 for last week, and so on."),
  }, (lifter, input) => core.week(lifter, input.weeks_ago));

  server.registerTool("get_program", {
    title: "The training program",
    description: "The fixed program itself: which lifts fall on which day, sets per week, and the rules for progression, lighter cycles and coming back after a break. It is the same for every lifter.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => say(core.program()));

  // ── Changing ──

  changes("log_body_measurement", {
    title: "Log body weight",
    description: "Add a body weight reading, with body fat if known. The newest reading also updates the body weight behind the calorie targets, as it does in the app. Calling it twice adds two readings.",
    repeatable: false,
  }, {
    weight: z.number().describe("Body weight, in the lifter's weight unit (see weight_unit in any reply)."),
    body_fat_percent: z.number().optional().describe("Body fat percentage. Leave out to carry over the last reading's value."),
    date: z.string().optional().describe("The day of the reading, YYYY-MM-DD. Default: today."),
  }, (lifter, input) => core.logBody(lifter, input, crypto.randomUUID()));

  changes("update_body_log_entry", {
    title: "Correct a body log reading",
    description: "Change the weight, body fat or date of one existing body log reading. Get its id from get_body_log.",
  }, {
    id: z.string().describe("The reading's id, from get_body_log."),
    weight: z.number().optional().describe("New body weight, in the lifter's weight unit."),
    body_fat_percent: z.number().optional().describe("New body fat percentage."),
    date: z.string().optional().describe("New date, YYYY-MM-DD."),
  }, (lifter, input) => core.editBody(lifter, input));

  changes("delete_body_log_entry", {
    title: "Remove a body log reading",
    description: "Remove one body log reading. Only do this when the lifter asked for that reading to be removed.",
    removes: true,
  }, {
    id: z.string().describe("The reading's id, from get_body_log."),
  }, (lifter, input) => core.removeBody(lifter, input.id));

  changes("set_working_weight", {
    title: "Set a lift's working weight",
    description: "Change the working weight of one lift, as the Settings screen in the app does. The reply says which weight the next workout will actually use: from cycle 2 on, a pending goal weight comes first, and weights are lower while easing back after a break.",
  }, {
    lift: z.string().describe("A lift id from list_lifts, such as bench_4."),
    weight: z.number().describe("The new working weight, in the lifter's weight unit. For chin-ups it is the weight added to bodyweight."),
  }, (lifter, input) => core.setWorkingWeight(lifter, input));

  changes("set_lift_jump", {
    title: "Set a lift's jump per cycle",
    description: "Change how much heavier the goal weight is each cycle for one compound lift (for example 5 lb, or 2.5 lb for slower progress). It applies from the next cycle's goal.",
  }, {
    lift: z.string().describe("A compound lift id from list_lifts, such as ohp_4. Accessories have no cycle goal."),
    jump: z.number().describe("The jump, in the lifter's weight unit."),
  }, (lifter, input) => core.setJump(lifter, input));

  changes("update_nutrition", {
    title: "Update nutrition details",
    description: "Change the details behind the daily calorie and macro targets. Give only what changes. The reply has the new targets. If nothing is saved yet, every detail is needed.",
  }, {
    age: z.number().optional().describe("Age in years."),
    height: z.number().optional().describe("Height: inches when the weight unit is lb, centimetres when it is kg."),
    body_weight: z.number().optional().describe("Body weight, in the lifter's weight unit. Logging a body measurement updates this too."),
    sex: z.enum(["male", "female"]).optional().describe("Used by the calorie formula."),
    activity_level: z.enum(["sedentary", "light", "moderate", "active", "very_active"]).optional().describe("Day-to-day activity outside lifting."),
    goal: z.enum(["bulk", "cut", "maintain"]).optional().describe("bulk adds 400 calories a day, cut removes 400, maintain adds none."),
  }, (lifter, input) => core.setNutrition(lifter, input));

  changes("set_rest_times", {
    title: "Set default rest times",
    description: "Change the default rest between sets, in seconds, for compound lifts, accessories or both. A lift with its own rest time set in the app keeps it.",
  }, {
    compound_seconds: z.number().optional().describe("Rest after compound sets, in whole seconds."),
    accessory_seconds: z.number().optional().describe("Rest after accessory sets, in whole seconds."),
  }, (lifter, input) => core.setRest(lifter, input));

  changes("set_program_position", {
    title: "Move the place in the program",
    description: "Set which cycle, week or day comes next, for example to repeat a week or skip a day. It does not log or remove any workout, and it is refused while a workout is in progress. Only do this when the lifter asked for it.",
  }, {
    cycle: z.number().optional().describe("Cycle number, 1 or more. Every sixth cycle is a lighter one."),
    week: z.number().optional().describe("Week of the cycle: 1, 2 or 3."),
    day: z.number().optional().describe("The next workout day: 1, 2, 3, 5 or 6."),
  }, (lifter, input) => core.setPosition(lifter, input));

  return server;
}

const serve = pipeline(
  [
    // Tells an assistant that has no pass yet where a lifter can approve one.
    withOAuthProtectedResource({
      resourceServer: request => new URL(request.url).origin + PATH,
      authorizationServer: fromSupabaseUrl(SUPABASE_URL),
    }),
    // Turns everything away without a valid pass, and scopes the database
    // client to the lifter the pass belongs to.
    withSupabase({
      auth: "user",
      env: { url: SUPABASE_URL, publishableKeys: { default: PUBLISHABLE_KEY } },
    }),
  ],
  async (request, context) => {
    const uid = context.userClaims?.id;
    if (!uid) return new Response("Unauthorized", { status: 401 });
    const db = context.supabase as unknown as Database;
    const pass = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

    // Units, plates and per-lift rests live on the account. Ask for the
    // current copy once per request; the copy inside the pass can be an hour old.
    let saved: Promise<Record<string, unknown>> | undefined;
    const preferences = () => saved ??= (async () => {
      try {
        const { data } = await db.auth.getUser(pass);
        if (data.user?.id === uid) return data.user.user_metadata ?? {};
      } catch {
        // Fall through to the copy in the pass.
      }
      return context.userClaims?.userMetadata ?? {};
    })();

    const handler = createMcpHandler(() => connector({ db, uid, preferences }), {
      onerror: error => console.error("MCP request failed", error),
    });
    return handler.fetch(request);
  },
);

// The host may hand over the address in a few spellings. Settle on one.
function settle(request: Request): Request {
  const url = new URL(request.url);
  const wellKnown = "/.well-known/oauth-protected-resource";
  let path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/api/mcp" || path.startsWith("/api/mcp/")) path = PATH + path.slice("/api/mcp".length);
  // vercel.json marks the discovery addresses with ?route=metadata.
  if (url.searchParams.get("route") === "metadata" || path === wellKnown || path.startsWith(wellKnown + "/")) path = METADATA;
  if (path === url.pathname && !url.search) return request;
  url.pathname = path;
  url.search = "";
  return new Request(url, request);
}

export default {
  fetch: (request: Request) => serve(settle(request)),
};
