import type { CurrentSessionData, WorkoutLogInput } from "./types";

export type SavedWorkout = WorkoutLogInput & { user_id: string; deleted?: boolean };
type Session = { id: string; data: CurrentSessionData };

export type BackupSnapshot = {
  uid: string;
  history: SavedWorkout[];
  active: Session | null;
};

export type BackupResult = {
  total: number;
  matched: number;
  active: "none" | "matched" | "missing";
};

export interface BackupReader {
  history(uid: string, ids: string[], signal: AbortSignal): Promise<SavedWorkout[]>;
  active(uid: string, signal: AbortSignal): Promise<Session | null>;
}

// Postgres can reorder JSON keys and use a different offset for the same instant.
// Keep array order, set flags and all logged values significant.
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  });
}

function sameWorkout(local: SavedWorkout, remote: SavedWorkout): boolean {
  return !remote.deleted && local.id === remote.id && local.user_id === remote.user_id
    && local.date === remote.date && local.day === remote.day && local.week === remote.week
    && local.cycle === remote.cycle
    && (local.completed_at === remote.completed_at ||
      (local.completed_at != null && remote.completed_at != null &&
        new Date(local.completed_at).getTime() === new Date(remote.completed_at).getTime()))
    && stableJson(local.exercises) === stableJson(remote.exercises);
}

export function isVerified(result: BackupResult): boolean {
  return result.matched === result.total && result.active !== "missing" &&
    (result.total > 0 || result.active === "matched");
}

// Compare local -> cloud. Entries that only exist on another device do not
// invalidate a backup. A check never writes, deletes or downloads into the store.
export async function verifyWorkoutBackup(
  { uid, history, active }: BackupSnapshot,
  reader: BackupReader,
  signal: AbortSignal
): Promise<BackupResult> {
  const rows = history.filter(row => !row.deleted);
  if (!uid || rows.some(row => row.user_id !== uid || !row.id) || (active && active.id !== uid)) {
    throw new Error("Workout ownership could not be confirmed.");
  }
  const result: BackupResult = { total: rows.length, matched: 0, active: "none" };
  const checkCancelled = () => {
    if (signal.aborted) throw new Error("Check cancelled.");
  };
  if (active) {
    checkCancelled();
    const copy = await reader.active(uid, signal);
    result.active = copy?.id === uid && stableJson(copy.data) === stableJson(active.data)
      ? "matched" : "missing";
  }
  // Bound the URL size and avoid relying on the server's default row limit.
  const pageSize = 40;
  for (let start = 0; start < rows.length; start += pageSize) {
    checkCancelled();
    const page = rows.slice(start, start + pageSize);
    const copies = await reader.history(uid, page.map(row => row.id), signal);
    const byId = new Map(copies.map(row => [row.id, row]));
    for (const row of page) {
      const copy = byId.get(row.id);
      if (copy && sameWorkout(row, copy)) result.matched++;
    }
  }
  checkCancelled();
  return result;
}
