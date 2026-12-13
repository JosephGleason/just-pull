import { defaultGym, validGym, validMovement, validRest, type GymPreferences } from "./gymData";
import { defaultRack, isRack, type Rack } from "./utils/plates";
import type { Units } from "./types";

type Properties = Record<string, unknown>;

// Account preferences are independent so edits on two phones to different
// movements (or two racks) don't replace each other. A null removes a key.
const prefix = "jp_g1_";
const notePrefix = prefix + "n_";
const restPrefix = prefix + "r_";
const rackKey = (unit: Units) => prefix + unit;
const unitsKey = prefix + "units";

export interface GymAccount {
  read: (uid: string, signal: AbortSignal) => Promise<Properties>;
  write: (uid: string, patch: Properties, signal: AbortSignal) => Promise<void>;
}

export function gymKey(key: string) {
  return key === unitsKey || key === rackKey("lb") || key === rackKey("kg") ||
    (key.startsWith(restPrefix) && validMovement(key.slice(restPrefix.length))) ||
    (key.startsWith(notePrefix) && validMovement(key.slice(notePrefix.length)));
}

function packRack(rack: Rack) {
  return [rack.bar, ...rack.plates.flatMap(({ weight, pairs }) => [weight, pairs])];
}

function unpackRack(raw: unknown) {
  if (!Array.isArray(raw) || raw.length % 2 !== 1 || raw.some(n => typeof n !== "number")) {
    throw new Error("Invalid plate list");
  }
  const rack: Rack = { bar: raw[0], plates: [] };
  for (let i = 1; i < raw.length; i += 2) rack.plates.push({ weight: raw[i], pairs: raw[i + 1] });
  if (!isRack(rack)) throw new Error("Invalid plates");
  return rack;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function gymFields(gym: GymPreferences) {
  const values: Properties = {};
  if (gym.units) values[unitsKey] = gym.units;
  for (const unit of ["lb", "kg"] as const) {
    const rack = packRack(gym.racks[unit]);
    if (!same(rack, packRack(defaultRack(unit)))) values[rackKey(unit)] = rack;
  }
  for (const [key, text] of Object.entries(gym.notes)) values[notePrefix + key] = text;
  for (const [key, seconds] of Object.entries(gym.rests ?? {})) values[restPrefix + key] = seconds;
  return values;
}

export function changedFields(before: GymPreferences, after: GymPreferences) {
  const a = gymFields(before), b = gymFields(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(key => !same(a[key], b[key]));
}

function readGym(fields: Properties) {
  const gym = defaultGym();
  for (const [key, value] of Object.entries(fields)) {
    if (value == null || !gymKey(key)) continue;
    if (key === unitsKey) {
      if (value !== "kg" && value !== "lb") throw new Error("Invalid units");
      gym.units = value;
    } else if (key.startsWith(restPrefix)) {
      if (!validRest(value)) throw new Error("Invalid rest timer");
      (gym.rests ??= {})[key.slice(restPrefix.length)] = value;
    } else if (key.startsWith(notePrefix)) {
      if (typeof value !== "string") throw new Error("Invalid note");
      gym.notes[key.slice(notePrefix.length)] = value;
    } else {
      gym.racks[key === rackKey("lb") ? "lb" : "kg"] = unpackRack(value);
    }
  }
  if (!validGym(gym)) throw new Error("Invalid gym backup");
  return gym;
}

export class GymCapacityError extends Error {}

// Auth includes user preferences in session tokens. Bound their serialized
// size before writing, including non-ASCII notes and other account fields.
const maxBytes = 2800;
function size(values: Properties) {
  const json = JSON.stringify(values);
  return encodeURIComponent(json).replace(/%[a-f\d]{2}/gi, "x").length;
}

export async function syncGym(
  account: GymAccount, uid: string, local: GymPreferences, pending: string[], signal: AbortSignal,
) {
  const before = await account.read(uid, signal);
  const remote = readGym(before);
  const original = gymFields(remote);
  const desired = gymFields(local);
  const patch: Properties = {};
  const merged = { ...before };
  for (const key of pending) {
    if (!gymKey(key)) throw new Error("Invalid gym key");
    if (same(original[key], desired[key])) continue;
    patch[key] = desired[key] ?? null;
    if (desired[key] === undefined) delete merged[key];
    else merged[key] = desired[key];
  }
  if (!Object.keys(patch).length) return remote;
  if (size(merged) > maxBytes && size(merged) >= size(before)) throw new GymCapacityError();
  if (signal.aborted) throw new Error("Check stopped");
  await account.write(uid, patch, signal);
  // A successful request alone isn't evidence that the saved values match.
  const verified = readGym(await account.read(uid, signal));
  const confirmed = gymFields(verified);
  if (pending.some(key => !same(confirmed[key], desired[key]))) throw new Error("Backup did not match");
  return verified;
}

export async function clearGymBackup(account: GymAccount, uid: string, signal: AbortSignal) {
  const current = await account.read(uid, signal);
  const keys = Object.keys(current).filter(key => gymKey(key) && current[key] != null);
  if (!keys.length) return;
  await account.write(uid, Object.fromEntries(keys.map(k => [k, null])), signal);
  const copy = await account.read(uid, signal);
  if (Object.keys(copy).some(key => gymKey(key) && copy[key] != null)) throw new Error("Backup still present");
}
