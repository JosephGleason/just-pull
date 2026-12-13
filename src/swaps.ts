import { MAX_LOAD } from "./utils/plates";
import { movementKey, PROGRAM } from "./program";
import type { ExerciseLog, SessionExercise } from "./types";

type Equipment = "Machine" | "Cable" | "Dumbbells" | "Dumbbell" | "Kettlebell";

export interface Variation {
  key: string;
  name: string;
  equipment: Equipment;
  short: string;
}

type Option = [id: string, name: string, equipment: Equipment, short: string];

// Ids are stable even if display names change. Keep distinct angles,
// implements and rep ranges separate in history and in record comparisons.
const choices: Record<string, Option[]> = {
  bench: [
    ["machine_press", "Machine Chest Press", "Machine", "Chest"],
    ["db_bench", "Dumbbell Bench", "Dumbbells", "DB bench"],
  ],
  incline_press: [
    ["incline_machine", "Incline Machine Press", "Machine", "Incline"],
    ["incline_db", "Incline Dumbbell Press", "Dumbbells", "DB incl."],
  ],
  deadlift: [
    ["db_deadlift", "Dumbbell Deadlift", "Dumbbells", "DB dead"],
    ["kb_deadlift", "Kettlebell Deadlift", "Kettlebell", "KB dead"],
  ],
  chinups: [
    ["pulldown", "Lat Pulldown", "Cable", "Pulldown"],
    ["machine_pulldown", "Machine Pulldown", "Machine", "Pull"],
  ],
  bb_rows: [
    ["seated_row", "Seated Cable Row", "Cable", "Cable row"],
    ["machine_row", "Machine Row", "Machine", "Row"],
  ],
  squat: [
    ["leg_press", "Leg Press", "Machine", "Legs"],
    ["goblet", "Goblet Squat", "Dumbbell", "Goblet"],
  ],
  ohp: [
    ["machine_ohp", "Machine Shoulder Press", "Machine", "Press"],
    ["db_ohp", "Dumbbell Shoulder Press", "Dumbbells", "DB press"],
  ],
  curls: [
    ["cable_curl", "Cable Curl", "Cable", "Cable curl"],
    ["hammer_curl", "Hammer Curl", "Dumbbells", "Hammer"],
  ],
  flies: [
    ["pec_deck", "Pec Deck", "Machine", "Pec deck"],
    ["cable_fly", "Cable Fly", "Cable", "Cable fly"],
  ],
  tricep_ext: [
    ["pushdown", "Triceps Pushdown", "Cable", "Pushdown"],
    ["tricep_machine", "Triceps Machine", "Machine", "Triceps"],
  ],
  calf_raise: [
    ["seated_calf", "Seated Calf Raise", "Machine", "Seated"],
    ["db_calf", "Dumbbell Calf Raise", "Dumbbells", "DB calf"],
  ],
  rear_delt_fly: [
    ["reverse_deck", "Reverse Pec Deck", "Machine", "Reverse"],
    ["rear_cable", "Rear Delt Cable Fly", "Cable", "Rear fly"],
  ],
  lat_raise: [
    ["machine_lateral", "Machine Lateral Raise", "Machine", "Lateral"],
    ["cable_lateral", "Cable Lateral Raise", "Cable", "Cable"],
  ],
};

const prescribed = new Map(PROGRAM.flatMap(day => day.exercises.map(ex => [ex.key, ex] as const)));

export function scheduledKey(ex: ExerciseLog): string {
  return ex.replaces ?? ex.key;
}

export function scheduledName(ex: ExerciseLog): string {
  return prescribed.get(scheduledKey(ex))?.name ?? ex.name;
}

export function alternatives(ex: ExerciseLog): Variation[] {
  const scheduled = prescribed.get(scheduledKey(ex));
  if (!scheduled) return [];
  return (choices[movementKey(scheduled.key)] ?? []).map(([id, name, equipment, short]) => ({
    key: `swap_${id}_${scheduled.reps}`, name, equipment, short,
  }));
}

export function variation(ex: ExerciseLog) {
  return ex.replaces ? alternatives(ex).find(option => option.key === ex.key) : undefined;
}

export function earlierCount(ex: SessionExercise): number {
  return ex.earlier?.reduce((sum, previous) => sum + previous.sets.length, 0) ?? 0;
}

// Keep session-only fields out of finished workout logs and nested movements.
export function performed(ex: SessionExercise): ExerciseLog {
  const { name, key, reps, type, sets, replaces } = ex;
  return { name, key, reps, type, sets, ...(replaces ? { replaces } : {}) };
}

export interface SwapChoice {
  key: string;
  weight?: number;
}

// One navigation tab per scheduled lift, even when the lifter changes
// equipment mid-workout. Keep each actual set under its own movement key.
// Returning to a movement restores the sets already logged on it.
export function changeMovement(current: SessionExercise, choice: SwapChoice): SessionExercise | null {
  const plan = prescribed.get(scheduledKey(current));
  if (!plan || current.key === choice.key) return null;
  const original = choice.key === plan.key;
  const alternate = alternatives(current).find(option => option.key === choice.key);
  if (!original && !alternate) return null;

  const logged = [...(current.earlier ?? [])];
  if (current.sets.length) logged.push(performed(current));
  const existing = logged.find(row => row.key === choice.key);
  const earlier = logged.filter(row => row.key !== choice.key);
  const weight = choice.weight;
  if (alternate && !existing && (weight == null || !Number.isFinite(weight) || weight <= 0 ||
      weight > MAX_LOAD || Math.round(weight * 100) / 100 !== weight)) return null;
  return {
    name: alternate?.name ?? plan.name,
    key: choice.key,
    type: plan.type,
    reps: plan.reps,
    sets: existing?.sets ?? [],
    ...(alternate ? { replaces: plan.key, startingWeight: existing?.sets[0]?.weight ?? weight } : {}),
    ...(earlier.length ? { earlier } : {}),
  };
}
