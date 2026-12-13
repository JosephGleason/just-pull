import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { gymAccount } from "../lib/gymAccount";
import type { Units } from "../types";
import { createPlateCalculator } from "../utils/plates";
import { createGymStore } from "../gym";

const GymContext = createContext<ReturnType<typeof createGymStore> | null>(null);

export function GymProvider({ uid, children }: React.PropsWithChildren<{ uid: string | null }>) {
  const store = useMemo(() => createGymStore(uid, gymAccount), [uid]);
  useEffect(() => {
    if (!uid) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retry = 0;
    function schedule() {
      clearTimeout(timer);
      const { status, backup } = store.getSnapshot();
      if (status !== "ready") return;
      if (backup === "waiting") {
        retry = 0;
        timer = setTimeout(() => { void store.sync(); }, 450);
      } else if (backup === "unconfirmed" && AppState.currentState !== "background") {
        const delay = [5, 15, 60, 180][Math.min(retry++, 3)];
        timer = setTimeout(() => { void store.sync(); }, delay * 1000);
      }
    }
    const unsubscribe = store.subscribe(schedule);
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") void store.sync();
      else if (store.getSnapshot().backup === "waiting") void store.sync();
    });
    void store.load().then(schedule);
    return () => {
      unsubscribe();
      sub.remove();
      clearTimeout(timer);
      store.cancel();
    };
  }, [store, uid]);
  return <GymContext.Provider value={store}>{children}</GymContext.Provider>;
}

export function useGym() {
  const store = useContext(GymContext);
  if (!store) throw new Error("Missing GymProvider");
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, store };
}

export function usePlates(units: Units) {
  const { gym, status } = useGym();
  const rack = gym.racks[units];
  const calculate = useMemo(() => createPlateCalculator(rack, units), [rack, units]);
  return { rack, calculate, ready: status === "ready" };
}
