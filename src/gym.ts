import AsyncStorage from "@react-native-async-storage/async-storage";
import { defaultGym, validGym, withNote, withRest, type GymPreferences } from "./gymData";
import {
  changedFields, clearGymBackup, gymFields, gymKey, GymCapacityError, syncGym, type GymAccount,
} from "./gymBackup";
import type { Units } from "./types";
import type { Rack } from "./utils/plates";

export { defaultGym, NOTE_LENGTH, withNote, type GymPreferences } from "./gymData";

type Status = "loading" | "ready" | "error";
export type GymBackup = "waiting" | "checking" | "verified" | "empty" | "unconfirmed" | "capacity";
type Snapshot = { status: Status; gym: GymPreferences; backup: GymBackup; checkedAt?: number };

// Store edits and the list of unsent changes together. A restart or network
// failure cannot forget a deletion or turn a blank new phone into an upload.
export function createGymStore(uid: string | null, account?: GymAccount) {
  const key = `just-pull:gym:v1:${uid}`;
  const listeners = new Set<() => void>();
  let state: Snapshot = { status: "loading", gym: defaultGym(), backup: "waiting" };
  let pending: string[] = [];
  let revision = 0;
  let request: AbortController | undefined;
  let clearing = false;
  function publish(next: Snapshot) {
    state = next;
    listeners.forEach(notify => notify());
  }

  // Serialize phone writes only. A slow cloud request never blocks typing.
  let tail = Promise.resolve();
  function queue(action: () => Promise<void>) {
    const next = tail.then(action);
    tail = next.catch(() => {});
    return next;
  }

  async function persist(gym: GymPreferences, changes: string[]) {
    await AsyncStorage.setItem(key, JSON.stringify({ ...gym, pending: changes }));
    pending = changes;
    revision++;
  }

  function load() {
    return queue(async () => {
      if (!uid || state.status === "ready") return;
      publish({ ...state, status: "loading" });
      try {
        const value = await AsyncStorage.getItem(key);
        const saved = value === null ? defaultGym() : JSON.parse(value);
        if (!validGym(saved)) throw new Error("Invalid gym settings");
        const { notes, racks, units, rests } = saved;
        const gym: GymPreferences = { notes, racks, ...(units ? { units } : {}), ...(rests ? { rests } : {}) };
        // Previous releases stored only custom racks and notes locally. Seed
        // the first backup with those fields, never the default inventory.
        const changes = saved.pending ?? Object.keys(gymFields(gym));
        if (!Array.isArray(changes) || !changes.every(k => typeof k === "string" && gymKey(k))) {
          throw new Error("Invalid pending changes");
        }
        pending = changes;
        revision++;
        publish({ status: "ready", gym, backup: "waiting" });
      } catch {
        publish({ ...state, status: "error" });
      }
    });
  }

  function save(change: (current: GymPreferences) => GymPreferences) {
    return queue(async () => {
      if (!uid || state.status !== "ready" || clearing) throw new Error("Gym preferences unavailable");
      const gym = change(state.gym);
      if (!validGym(gym)) throw new Error("Invalid gym settings");
      const changes = [...new Set([...pending, ...changedFields(state.gym, gym)])];
      await persist(gym, changes);
      publish({ status: "ready", gym, backup: "waiting" });
    });
  }

  function cancel() {
    request?.abort();
    request = undefined;
  }

  async function sync() {
    await tail;
    if (!uid || !account || state.status !== "ready" || request || clearing) return;
    const controller = request = new AbortController();
    const version = revision;
    const current = () => request === controller && revision === version && !clearing;
    const timeout = setTimeout(() => controller.abort(), 15000);
    publish({ ...state, backup: "checking" });
    try {
      const gym = await syncGym(account, uid, state.gym, pending, controller.signal);
      await queue(async () => {
        if (!current() || controller.signal.aborted) return;
        if (pending.length || changedFields(state.gym, gym).length) await persist(gym, []);
        if (request !== controller || clearing) return;
        const backup = Object.keys(gymFields(gym)).length ? "verified" : "empty";
        publish({ status: "ready", gym, backup, checkedAt: Date.now() });
      });
    } catch (error) {
      if (current()) publish({ ...state, backup: error instanceof GymCapacityError ? "capacity" : "unconfirmed" });
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = undefined;
        // A newer edit arrived while checking. It stays in the local queue.
        if (state.backup === "checking") publish({ ...state, backup: "unconfirmed" });
        else if (state.backup === "waiting") publish({ ...state });
      }
    }
  }

  async function clear() {
    if (clearing) throw new Error("Reset in progress");
    clearing = true;
    cancel();
    try {
      if (uid && account) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try { await clearGymBackup(account, uid, controller.signal); }
        finally { clearTimeout(timeout); }
      }
      await queue(async () => {
        if (uid) await AsyncStorage.removeItem(key);
        pending = [];
        revision++;
        publish({ status: "ready", gym: defaultGym(), backup: "empty" });
      });
    } catch (error) {
      publish({ ...state, backup: "unconfirmed" });
      throw error;
    } finally {
      clearing = false;
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    load, sync, cancel, clear,
    saveUnits: (units: Units) => save(gym => ({ ...gym, units })),
    saveNote: (key: string, text: string) => save(gym => withNote(gym, key, text)),
    saveRest: (key: string, seconds?: number) => save(gym => withRest(gym, key, seconds)),
    saveRack: (units: Units, rack: Rack) =>
      save(gym => ({ ...gym, racks: { ...gym.racks, [units]: rack } })),
  };
}
