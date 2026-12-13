export const MS_PER_DAY = 86_400_000;

export function toDate(s: string): Date {
  return new Date(s.slice(0, 10) + "T00:00:00Z");
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// Calendar keys use the phone's day, even when UTC has crossed midnight.
export function localDay(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

export function workoutDay(workout: { date: string; completed_at: string | null }): string {
  // Older versions stored the UTC date of completion. Preserve explicit
  // calendar dates (and undated imports) and only correct that old convention.
  const instant = workout.completed_at && new Date(workout.completed_at);
  if (instant && Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === workout.date) {
    return localDay(instant);
  }
  return workout.date;
}

export function elapsedSeconds(start?: string, end = Date.now()) {
  if (!start) return null;
  // The device cache can revive ISO strings as Date instances. Date.parse
  // would stringify a Date first and lose its milliseconds.
  const delta = end - new Date(start).getTime();
  return Number.isFinite(delta) && delta >= 0 ? Math.floor(delta / 1000) : null;
}

export function elapsedClock(seconds: number | null) {
  if (seconds == null) return "—";
  const hours = Math.floor(seconds / 3600);
  return hours ? `${hours}:${formatTime(seconds % 3600).padStart(5, "0")}` : formatTime(seconds);
}

export function workoutSeconds(row: {
  completed_at: string | null; exercises: { session_started_at?: string }[];
}) {
  // created_at is the upload timestamp, often after completion. Earlier
  // releases never stored a start in history, so don't invent a duration.
  const start = row.exercises.find(ex => ex.session_started_at)?.session_started_at;
  return row.completed_at ? elapsedSeconds(start, new Date(row.completed_at).getTime()) : null;
}

export function durationLabel(seconds: number | null) {
  if (seconds == null) return "—";
  if (seconds < 60) return seconds === 0 ? "<1s" : `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
