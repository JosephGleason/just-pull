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
