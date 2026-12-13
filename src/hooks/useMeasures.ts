import { useMemo } from "react";
import { useSelector } from "@legendapp/state/react";
import { profile$ } from "../lib/store";
import { measures } from "../measures";
import type { Units } from "../types";
import { useGym } from "./useGym";
import { useWorkoutHistory } from "./useWorkoutHistory";

export function useMeasures() {
  const base = useSelector(profile$.units) as Units | undefined;
  const { gym } = useGym();
  return useMemo(() => measures(base ?? "lb", gym.units), [base, gym.units]);
}

// Display only. Records and program decisions always use the original values.
export function useDisplayHistory() {
  const rows = useWorkoutHistory();
  const format = useMeasures();
  return useMemo(() => format.history(rows), [format, rows]);
}
