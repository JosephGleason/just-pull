import { movementKey } from "./program";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Units } from "./types";
import { defaultRack, isRack, type Rack } from "./utils/plates";

export const NOTE_LENGTH = 180;

export interface GymPreferences {
  notes: Record<string, string>;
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

function validGym(data: GymPreferences) {
  return data?.notes && typeof data.notes === "object" && !Array.isArray(data.notes)
    && Object.values(data.notes).every(text => typeof text === "string" && text.length <= NOTE_LENGTH)
    && isRack(data.racks?.lb) && isRack(data.racks?.kg);
}

// Keep local reminders out of workout history. Scope reads and writes to the
// signed-in lifter, including after a sign-out on a shared phone.
export function createGymStore(uid: string | null) {
  const key = `just-pull:gym:v1:${uid}`;
  const listeners = new Set<() => void>();
  type Snapshot = { status: "loading" | "ready" | "error"; gym: GymPreferences };
  let state: Snapshot = { status: "loading", gym: defaultGym() };
  function publish(next: Snapshot) {
    state = next;
    listeners.forEach(notify => notify());
  }

  // Apply each edit to the last successful write. A slow or failed save
  // cannot replace a newer note, or make a failed edit appear permanent.
  let tail = Promise.resolve();
  function queue(action: () => Promise<void>) {
    const next = tail.then(action);
    tail = next.catch(() => {});
    return next;
  }

  function load() {
    return queue(async () => {
      if (!uid || state.status === "ready") return;
      publish({ ...state, status: "loading" });
      try {
        const saved = await AsyncStorage.getItem(key);
        const gym: GymPreferences = saved === null ? defaultGym() : JSON.parse(saved);
        if (!validGym(gym)) throw new Error("Invalid gym settings");
        publish({ status: "ready", gym });
      } catch {
        // A transient read error must never overwrite a lifter's stored data.
        publish({ ...state, status: "error" });
      }
    });
  }
  function save(change: (current: GymPreferences) => GymPreferences) {
    return queue(async () => {
      if (!uid || state.status !== "ready") throw new Error("Gym preferences unavailable");
      const gym = change(state.gym);
      if (!validGym(gym)) throw new Error("Invalid gym settings");
      await AsyncStorage.setItem(key, JSON.stringify(gym));
      publish({ status: "ready", gym });
    });
  }
  return {
    getSnapshot: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    load,
    saveNote: (key: string, text: string) => save(gym => withNote(gym, key, text)),
    saveRack: (units: Units, rack: Rack) =>
      save(gym => ({ ...gym, racks: { ...gym.racks, [units]: rack } })),
    clear: () => queue(async () => {
      if (uid) await AsyncStorage.removeItem(key);
      publish({ status: "ready", gym: defaultGym() });
    }),
  };
}
