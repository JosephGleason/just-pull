import { movementKey } from "./program";
import { variation } from "./swaps";
import type { ExerciseLog, Units } from "./types";
import { MAX_LOAD, readWeight } from "./utils/plates";

// A dumbbell swap has always been stored as the combined load. Some regular
// accessories can also be done with cables, so those offer a calculator only.
export function pairedLift(lift: ExerciseLog) {
  return variation(lift)?.equipment === "Dumbbells";
}

export function canUsePair(lift: ExerciseLog) {
  return pairedLift(lift) || (!lift.replaces &&
    ["curls", "flies", "rear_delt_fly", "lat_raise"].includes(movementKey(lift.key)));
}

export function eachWeight(total: number) {
  // A rounded total such as 31.75 kg divides into 15.875 kg. Preserve that
  // half-step so a reps-only edit cannot change an old converted weight.
  return Math.round(total * 100) / 200;
}

export function readLoadInput(text: string, each: boolean, maximum = MAX_LOAD) {
  const decimal = text.trim().replace(",", ".");
  if (/^0+(\.0{0,2})?$/.test(decimal)) return 0;
  if (!each) return readWeight(decimal, maximum);
  if (!/^(?:\d+\.?|\d*\.\d{1,2}|\d*\.\d{2}5)$/.test(decimal)) return null;
  const hundredths = Math.round(Number(decimal) * 200);
  const total = hundredths / 100;
  return total > 0 && total <= maximum ? total : null;
}

export function readReps(text: string) {
  return /^\d{1,4}$/.test(text.trim()) ? Number(text) : null;
}

export function pairLabel(total: number, units: Units) {
  return `${eachWeight(total)} ${units} each · ${total} ${units} total`;
}

export function setLabel(lift: ExerciseLog, weight: number, units: Units, reps: number) {
  return pairedLift(lift)
    ? `2 × ${eachWeight(weight)} ${units} · ${reps} reps`
    : `${lift.key.startsWith("chinups") ? "+" : ""}${weight} ${units} × ${reps}`;
}
