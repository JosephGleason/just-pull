import { getProgramDay, getSetsForWeek } from "./program";
import { scheduledKey } from "./swaps";
import { workoutDay } from "./utils/date";
import type {
  CurrentSessionData, ExerciseLog, ExerciseWeightInput, SetLog, WorkoutLogInput, WorkoutLogRow,
} from "./types";

export interface SetChange {
  key: string;
  index: number;
  original: SetLog;
  weight: number;
  reps: number;
  failed: boolean;
}

export function sameSet(a: SetLog | undefined, b: SetLog) {
  return a && a.weight === b.weight && a.reps === b.reps && a.is_amrap === b.is_amrap &&
    a.is_pr === b.is_pr && !!a.failed === !!b.failed;
}

function correct<T extends ExerciseLog>(lift: T, edit: SetChange): T | null {
  const { index, key, weight, reps, failed, original } = edit;
  if (key !== lift.key || !Number.isInteger(index) || !sameSet(lift.sets[index], original) ||
      !Number.isFinite(weight) || weight < 0 || !Number.isSafeInteger(reps) ||
      reps < 0 || (!failed && reps === 0)) return null;
  return {
    ...lift,
    sets: lift.sets.map((set, i) => i !== index ? set : { ...set, weight, reps, failed }),
  };
}

function missed(lift: ExerciseLog) {
  return lift.sets.some(s => s.is_pr && (s.failed || s.reps < lift.reps));
}

// Locate the performed lift even after changing machines. Leave later sets,
// other movements and navigation intact. A miss from a previous session must
// never be cleared by changing a working set today.
export function correctLiveSet(
  session: CurrentSessionData, slot: number, edit: SetChange, weight?: ExerciseWeightInput,
  allowAttempt = true,
) {
  const active = session.exercises[slot];
  if (!active) return null;
  const before = active.key === edit.key ? active : active.earlier?.find(ex => ex.key === edit.key);
  if (!before) return null;
  const updated = correct(before, edit);
  if (!updated) return null;
  const tracked = weight && session.cycle > 1 && !before.replaces && before.type !== "black"
    && (weight.pr_status === "pending" || (weight.pr_status === "failed" && missed(before)));
  const goal = tracked && (allowAttempt || before.sets.some(s => s.is_pr))
    ? session.attempts?.[edit.key] ?? weight.pr : null;
  if (goal != null) {
    updated.sets = updated.sets.map(set => ({ ...set, is_pr: set.weight >= goal }));
  }
  const changed = active === before ? { ...active, sets: updated.sets } : {
    ...active, earlier: active.earlier?.map(ex => ex === before ? updated : ex),
  };
  const status = goal == null ? undefined : missed(updated) ? "failed" : "pending";
  const data: CurrentSessionData = {
    ...session,
    ...(goal == null ? {} : { attempts: { ...session.attempts, [edit.key]: goal } }),
    exercises: session.exercises.map((ex, i) => i === slot ? changed : ex),
  };
  return { data, status };
}

function prescribed(row: WorkoutLogInput, ex: ExerciseLog) {
  if (ex.planned_sets != null) return ex.planned_sets;
  const lift = getProgramDay(row.day).exercises.find(p => p.key === scheduledKey(ex));
  return lift ? getSetsForWeek(lift, row.week, row.cycle % 6 === 0) : null;
}

// Fix only the selected workout and any later star for this movement that
// depends on it. No replay of cycle progression or writes to working weights.
export function correctSavedSet(
  history: (WorkoutLogRow & { deleted?: boolean })[], uid: string, id: string, edit: SetChange,
) {
  const rows = history.filter(w => w && uid && w.user_id === uid && !w.deleted)
    .sort((a, b) => workoutDay(a).localeCompare(workoutDay(b)) ||
      (new Date(a.completed_at ?? "").getTime() || 0) - (new Date(b.completed_at ?? "").getTime() || 0));
  const changes: WorkoutLogRow[] = [];
  let best: number | undefined;
  let reached = false;
  for (const row of rows) {
    const before = row.exercises.find(ex => ex.key === edit.key);
    if (!before) continue;
    const selected = row.id === id;
    const lift = selected ? correct(before, edit) : before;
    if (!lift) return null;
    if (selected) reached = true;
    if (reached && lift.sets.length) {
      const all = lift.type !== "black" && lift.sets.length === prescribed(row, lift) &&
        lift.sets.every(set => set.reps >= lift.reps && !set.failed);
      const load = Math.min(...lift.sets.map(set => set.weight));
      // Old logs didn't capture the program target. Keep a proven first
      // record only when the correction still covers its original load.
      const legacyGoal = before.program_goal == null && best == null && before.sets.some(s => s.is_pr)
        ? Math.min(...before.sets.map(s => s.weight)) : undefined;
      const goal = before.program_goal ?? legacyGoal;
      const star = all && (best != null ? load > best : goal != null && load >= goal);
      const sets = lift.sets.map((s, i) => ({ ...s, is_pr: star && i === lift.sets.length - 1 }));
      if (selected || sets.some((s, i) => s.is_pr !== before.sets[i].is_pr)) {
        changes.push({ ...row, exercises: row.exercises.map(ex => ex === before
          ? { ...lift, sets, ...(legacyGoal != null ? { program_goal: legacyGoal } : {}) } : ex) });
      }
    }
    for (const set of lift.sets) {
      if (!set.failed && set.reps >= lift.reps && set.reps > 0) best = Math.max(best ?? 0, set.weight);
    }
  }
  return reached ? changes : null;
}
