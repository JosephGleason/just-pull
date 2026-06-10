import { MS_PER_DAY, toDate } from "./utils/date";

// ── Layoff / return-from-break easing ────────────────────────────────────────
// This is SEPARATE from the lvysaur program's deload.  The program deload runs
// every 6th cycle and cuts 2 *sets* at the same weight (spreadsheet cell C58:
// "Do every 6th cycle with 2 fewer sets") — that lives in getSetsForWeek and is
// the ONLY thing allowed to change set counts.
//
// This module reduces *working weight* only (sets untouched) when a lifter
// returns after time off, then ramps the weight back to 100% over a few weeks.
// It is derived purely from workout history — no persisted flag — so it
// self-activates on a >=21-day gap and self-clears once the ramp completes.
//
// Evidence for the tiers and ramps:
//   • <3 wks off: max strength is retained; losses are mostly neural → no cut.
//     (Enhance Physio; Competitive Edge detraining timeline)
//   • 3–6 wks off: structural decline begins (~3–4 wks), soreness/connective-
//     tissue risk on return → start 80%, ramp 80→90→100 over 3 wks.
//     (Cleveland Clinic / Legion: 80–85% short-break start + weekly ramp;
//      Stronger by Science: repeated-bout effect → first week light)
//   • 6 wks+ off: "treat as a beginner"; ~15–25% strength lost by 8 wks →
//     start 60%, ramp 60→73→87→100 over 4 wks.
//     (Lyle McDonald: 50–60% for 1+ month layoff; Stronger by Science)

export type LayoffSeverity = "none" | "moderate" | "extended";

// Weekly working-weight multipliers (index = weeks since returning).
const RAMPS: Record<Exclude<LayoffSeverity, "none">, readonly number[]> = {
  moderate: [0.8, 0.9, 1.0],
  extended: [0.6, 0.73, 0.87, 1.0],
};

export function layoffSeverityForDays(daysOff: number): LayoffSeverity {
  if (daysOff < 21) return "none";
  if (daysOff < 42) return "moderate";
  return "extended";
}

export interface LayoffReturnState {
  active: boolean;
  severity: LayoffSeverity;
  /** 0-based week index since the first session back. */
  weeksIn: number;
  /** Multiply the target working weight by this (1 = no reduction). */
  factor: number;
}

const INACTIVE: LayoffReturnState = {
  active: false,
  severity: "none",
  weeksIn: 0,
  factor: 1,
};

function build(severity: LayoffSeverity, weeksIn: number): LayoffReturnState {
  if (severity === "none") return INACTIVE;
  const ramp = RAMPS[severity];
  // weeksIn at/after the final (100%) rung → fully ramped back; mode clears.
  if (weeksIn >= ramp.length - 1) return INACTIVE;
  return { active: true, severity, weeksIn, factor: ramp[weeksIn] };
}

/**
 * Derive layoff-return state from workout-date history + the current date.
 * `workoutDates` are 'YYYY-MM-DD' strings in any order.
 */
export function computeLayoffReturn(
  workoutDates: string[],
  today: Date
): LayoffReturnState {
  if (workoutDates.length === 0) return INACTIVE; // brand-new user, not a return

  const daysMs = workoutDates
    .map((d) => toDate(d).getTime())
    .sort((a, b) => a - b);
  const todayMs = toDate(today.toISOString()).getTime();
  const last = daysMs[daysMs.length - 1];
  const daysSinceLast = Math.floor((todayMs - last) / MS_PER_DAY);

  // Still away — reduction applies to the upcoming first session back (week 0).
  if (daysSinceLast >= 21) {
    return build(layoffSeverityForDays(daysSinceLast), 0);
  }

  // Resumed recently — find the most recent >=21-day gap; the session right
  // after it anchors the ramp.
  for (let i = daysMs.length - 1; i >= 1; i--) {
    const gap = Math.floor((daysMs[i] - daysMs[i - 1]) / MS_PER_DAY);
    if (gap >= 21) {
      const weeksIn = Math.floor((todayMs - daysMs[i]) / (7 * MS_PER_DAY));
      return build(layoffSeverityForDays(gap), weeksIn);
    }
  }
  return INACTIVE;
}

/** Round a layoff-reduced weight to a barbell-friendly 2.5 increment. */
export function applyLayoffFactor(weight: number, factor: number): number {
  if (factor >= 1) return weight;
  return Math.round((weight * factor) / 2.5) * 2.5;
}
