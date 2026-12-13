import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { Units } from "../types";
import { createPlateCalculator } from "../utils/plates";
import { createGymStore } from "../gym";

const GymContext = createContext<ReturnType<typeof createGymStore> | null>(null);

export function GymProvider({ uid, children }: React.PropsWithChildren<{ uid: string | null }>) {
  const store = useMemo(() => createGymStore(uid), [uid]);
  useEffect(() => { void store.load(); }, [store]);
  return <GymContext.Provider value={store}>{children}</GymContext.Provider>;
}

export function useGym() {
  const store = useContext(GymContext);
  if (!store) throw new Error("Missing GymProvider");
  const { gym, status } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { gym, status, store };
}

export function usePlates(units: Units) {
  const { gym, status } = useGym();
  const rack = gym.racks[units];
  const calculate = useMemo(() => createPlateCalculator(rack, units), [rack, units]);
  return { rack, calculate, ready: status === "ready" };
}
