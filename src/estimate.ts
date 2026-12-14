import { countSession, pairing, partner } from "./dayPlan";
import { liftRest } from "./liftRest";
import { scheduledKey } from "./swaps";
import { workoutStats } from "./workoutStats";
import type { CurrentSessionData, ProfileRow, WorkoutLogInput, WorkoutPosition } from "./types";
import type { GymPreferences } from "./gymData";

// Exclude interrupted overnight sessions, quick tests and partial workouts.
// The median of recent visits keeps a single unusually long day from
// determining the next time. Older logs did not store start times.
export function typicalPace(rows: WorkoutLogInput[], day: number) {
  const samples: number[] = [];
  for (let i = rows.length - 1; i >= 0 && samples.length < 5; i--) {
    if (rows[i].day !== day) continue;
    const { complete, seconds, logged } = workoutStats(rows[i]);
    if (!complete || !logged || !seconds || seconds < 180 || seconds > 4 * 3600 || seconds / logged < 10) continue;
    samples.push(seconds / logged);
  }
  samples.sort((a, b) => a - b);
  const n = samples.length;
  const middle = (samples[Math.floor(n / 2)] + samples[Math.floor((n - 1) / 2)]) / 2;
  return { count: n, seconds: n ? middle : null };
}

export function timeEstimate(session: CurrentSessionData, targets: number[], position: WorkoutPosition,
  pace: ReturnType<typeof typicalPace>, gym: GymPreferences, profile: ProfileRow | null | undefined, now: number) {
  const progress = countSession(session, targets);
  const { exercises } = session;
  const remaining = exercises.map((ex, i) => Math.max(0, targets[i] - ex.sets.length));
  const last = remaining.reduce((idx, n, i) => n > 0 ? i : idx, -1);
  let rests = 0, paired = 0;
  const pauses = exercises.map(ex => liftRest(gym, ex, profile).seconds);
  remaining.forEach((count, i) => {
    if (!count) return;
    const key = scheduledKey(exercises[i]);
    const pair = pairing(session.pairs, key);
    const mate = pair && !pair.restEach ? exercises.findIndex(ex => scheduledKey(ex) === partner(pair, key)) : -1;
    const shared = mate > i ? Math.min(remaining[mate], count) : 0;
    paired += shared;
    rests += (count - shared) * pauses[i];
  });
  // No rest after the final work set. A live rest is based on its original
  // deadline, even when the setting for the next set has since changed.
  if (last >= 0) rests = Math.max(0, rests - pauses[last]);
  const activeRest = Math.max(0, ((position.rest?.endAt ?? 0) - now) / 1000);
  const stations = remaining.filter(n => n > 0).length;
  const plan = progress.left * 45 + Math.max(0, stations - 1) * 60 + rests;
  const seconds = pace.seconds == null ? plan :
    Math.max(progress.left * 15, pace.seconds * progress.left - paired * 45);
  const minutes = progress.left === 0 ? 0 : Math.max(1, Math.round((seconds + activeRest) / 60));
  const end = new Date(now + minutes * 60000);
  const clock = end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const tomorrow = new Date(now).toDateString() !== end.toDateString();
  return { ...progress, minutes, finish: tomorrow ? `${clock} tomorrow` : clock, samples: pace.count };
}
