import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { observable } from "@legendapp/state";
import { useSelector } from "@legendapp/state/react";
import { auth$ } from "../lib/auth";
import { workouts$ } from "../lib/store";
import type { WorkoutLogRow } from "../types";
import { localDay, workoutDay } from "../utils/date";

// Derive one ordered view when the store changes, even for nested inserts.
// Don't change dates or any other values in the saved rows.
const orderedHistory$ = observable(() => {
  const uid = auth$.uid.get();
  const rows = Object.values(workouts$.get() ?? {}) as (WorkoutLogRow & { deleted?: boolean })[];
  return rows.filter(w => w && !w.deleted && uid && w.user_id === uid)
    .map(w => ({ ...w, date: workoutDay(w) }))
    .sort((a, b) => a.date.localeCompare(b.date) ||
      (new Date(a.completed_at ?? "").getTime() || 0) - (new Date(b.completed_at ?? "").getTime() || 0));
});

export function useWorkoutHistory(): WorkoutLogRow[] {
  return useSelector(orderedHistory$);
}

// Recompute calendar views after midnight or when returning from the lock screen.
export function useToday() {
  const [day, setDay] = useState(() => localDay(new Date()));
  useEffect(() => {
    const refresh = () => setDay(localDay(new Date()));
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 100);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => { clearTimeout(timer); listener.remove(); };
  }, [day]);
  return day;
}
