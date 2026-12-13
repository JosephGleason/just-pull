import { movementKey } from "./program";
import type { Units } from "./types";
import { defaultRack, isRack, type Rack } from "./utils/plates";

export const NOTE_LENGTH = 180;

export interface GymPreferences {
  units?: Units;
  notes: Record<string, string>;
  rests?: Record<string, number>;
  racks: Record<Units, Rack>;
}

export function defaultGym(): GymPreferences {
  return { notes: {}, racks: { lb: defaultRack("lb"), kg: defaultRack("kg") } };
}

export function withNote(gym: GymPreferences, key: string, input: string): GymPreferences {
  const notes = { ...gym.notes };
  const movement = movementKey(key);
  const text = input.trim();
  if (text.length > NOTE_LENGTH) throw new Error("Note too long");
  if (text) notes[movement] = text;
  else delete notes[movement];
  return { ...gym, notes };
}

export const MAX_REST = 99 * 60 + 59;

export function validRest(seconds: unknown): seconds is number {
  return typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds >= 0 && seconds <= MAX_REST;
}

export function withRest(gym: GymPreferences, key: string, seconds?: number): GymPreferences {
  const rests = { ...gym.rests };
  const movement = movementKey(key);
  if (!validMovement(movement)) throw new Error("Invalid exercise");
  if (seconds === undefined) delete rests[movement];
  else if (validRest(seconds)) rests[movement] = seconds;
  else throw new Error("Invalid rest time");
  const next = { ...gym, rests: Object.keys(rests).length ? rests : undefined };
  if (!next.rests) delete next.rests;
  return next;
}

export function validMovement(key: string) {
  return /^[a-z][a-z0-9_]{0,63}$/.test(key) && !Object.prototype.hasOwnProperty.call(Object.prototype, key);
}

export function validGym(data: GymPreferences) {
  return data?.notes && (data.units == null || data.units === "lb" || data.units === "kg")
    && typeof data.notes === "object" && !Array.isArray(data.notes)
    && Object.keys(data.notes).every(validMovement)
    && Object.values(data.notes).every(text => typeof text === "string" && text.length <= NOTE_LENGTH)
    && (data.rests === undefined || (data.rests && typeof data.rests === "object" && !Array.isArray(data.rests)
      && Object.keys(data.rests).every(validMovement) && Object.values(data.rests).every(validRest)))
    && isRack(data.racks?.lb) && isRack(data.racks?.kg);
}
