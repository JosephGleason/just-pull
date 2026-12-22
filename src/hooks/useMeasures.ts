import { useMemo } from "react";
import { useSelector } from "@legendapp/state/react";
import { profile$ } from "../lib/store";
import type { LoadFit } from "../layoffReturn";
import { measures } from "../measures";
import type { Units } from "../types";
import { nearestLoad } from "../utils/plates";
import { useGym, usePlates } from "./useGym";
import { useWorkoutHistory } from "./useWorkoutHistory";

export function useMeasures() {
  const base = useSelector(profile$.units) as Units | undefined;
  const { gym } = useGym();
  return useMemo(() => measures(base ?? "lb", gym.units), [base, gym.units]);
}

// A weight the app reduces (easing back, or a drop after missed cycles)
// should be one this lifter can load. The rack is in the shown unit. Saved
// weights keep the account's unit.
export function useLoadFit(): LoadFit {
  const { units, display, store } = useMeasures();
  const { calculate } = usePlates(units);
  return useMemo(() => (weight: number) => {
    const load = nearestLoad(calculate, display(weight));
    return load == null ? null : store(load);
  }, [calculate, display, store]);
}

// Display only. Records and program decisions always use the original values.
export function useDisplayHistory() {
  const rows = useWorkoutHistory();
  const format = useMeasures();
  return useMemo(() => format.history(rows), [format, rows]);
}
