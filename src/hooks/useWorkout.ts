import { useRef } from "react";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { batch } from "@legendapp/state";
import { CurrentSessionData, ExerciseLog, SetLog, WorkoutLogInput, ProgramExercise, ExerciseWeightInput, CycleStateInput } from "../types";
import { getProgramDay, getSetsForWeek } from "../program";
import { completedExercises, getSetTargets } from "../workoutProgress";
import { applyLayoffFactor } from "../layoffReturn";
import { advanceCycleState, resetPrsForNewCycle } from "./useCycleState";
import { weights$, cycle_state$, current_session$, increments$, workouts$ } from "../lib/store";
import { auth$ } from "../lib/auth";

export function getTargetSets(
  exerciseKey: string,
  cycleState: CycleStateInput,
  programExercises: ProgramExercise[]
): number {
  const exercise = programExercises.find((e) => e.key === exerciseKey);
  if (!exercise) return 0;
  return getSetsForWeek(exercise, cycleState.week_number, cycleState.is_deload);
}

export function getTargetWeight(
  exerciseKey: string,
  weights: Record<string, ExerciseWeightInput>,
  cycleState: CycleStateInput,
  // Temporary multiplier from a return-from-layoff ramp (1 = no reduction).
  // Reduces the *displayed/target* load only — never mutates stored weights.
  layoffFactor: number = 1
): number {
  const w = weights[exerciseKey];
  if (!w) return 0;

  const base = baseTargetWeight(w, cycleState);
  return applyLayoffFactor(base, layoffFactor);
}

function baseTargetWeight(
  w: ExerciseWeightInput,
  cycleState: CycleStateInput
): number {
  // Black exercises (no PR tracking) — always return working weight
  if (w.pr_status === null) return w.working;

  // Cycle 1 — always use working weight (PRs not yet set)
  if (cycleState.cycle_number <= 1) return w.working;

  // Cycle 2+: use PR weight if pending or succeeded, working weight otherwise
  if ((w.pr_status === "pending" || w.pr_status === "succeeded") && w.pr !== null) {
    return w.pr;
  }

  return w.working;
}

export function countLoggedSets(exercises: ExerciseLog[]): number {
  return exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
}

export function buildSessionExercises(
  cycleState: CycleStateInput,
  weights: Record<string, ExerciseWeightInput>
): ExerciseLog[] {
  const programDay = getProgramDay(cycleState.next_day);
  const exercises: ExerciseLog[] = [];

  for (const programExercise of programDay.exercises) {
    const sets = getSetsForWeek(programExercise, cycleState.week_number, cycleState.is_deload);
    if (sets === 0) continue;

    exercises.push({
      name: programExercise.name,
      key: programExercise.key,
      reps: programExercise.reps,
      type: programExercise.type,
      sets: [],
    });
  }

  return exercises;
}

export function useWorkout() {
  const lastSessionSnapshotRef = useRef<CurrentSessionData | null>(null);
  // weights$ snapshots so a mid-session failPr write can be rolled back:
  //   - lastWeightsSnapshotRef: weights before the most recent logSet (undo)
  //   - sessionStartWeightsRef: weights when the session began (discard)
  const lastWeightsSnapshotRef = useRef<Record<string, ExerciseWeightInput> | null>(null);
  const sessionStartWeightsRef = useRef<Record<string, ExerciseWeightInput> | null>(null);

  const startWorkout = () => {
    const cycleState = cycle_state$.get();
    if (!cycleState) return;

    const currentWeights = weights$.get() ?? {};
    sessionStartWeightsRef.current = { ...currentWeights };
    const exercises = buildSessionExercises(cycleState, currentWeights);
    const sessionData: CurrentSessionData = {
      started_at: new Date().toISOString(),
      day: cycleState.next_day,
      week: cycleState.week_number,
      cycle: cycleState.cycle_number,
      exercises,
    };
    current_session$.set({ id: (cycleState as any).id, data: sessionData } as any);
  };

  const logSet = (exerciseIndex: number, set: SetLog, expectedIndex?: number): boolean => {
    const currentData = current_session$.get()?.data as CurrentSessionData | undefined;
    const cycle = cycle_state$.get();
    if (!currentData || !cycle) return false;
    const exercise = currentData.exercises[exerciseIndex];
    if (!exercise) return false;

    // Never turn navigation, a stale screen or an extra tap into another set.
    if (expectedIndex !== undefined && expectedIndex !== exercise.sets.length) return false;
    const limit = getSetTargets(currentData, cycle.is_deload)[exerciseIndex];
    if (exercise.sets.length >= limit || (set.reps <= 0 && !set.failed)) return false;

    // Snapshot before mutation so undoLastSet can restore.  Capture weights$
    // too: failPr may mutate it immediately after this logSet, and undo must
    // roll that back along with the logged set.
    lastSessionSnapshotRef.current = {
      ...currentData,
      exercises: currentData.exercises.map((ex: ExerciseLog) => ({
        ...ex,
        sets: [...ex.sets],
      })),
    };
    lastWeightsSnapshotRef.current = { ...(weights$.get() ?? {}) };

    const updatedExercises = currentData.exercises.map((ex: ExerciseLog, i: number) => {
      if (i !== exerciseIndex) return ex;
      return { ...ex, sets: [...ex.sets, set] };
    });

    const updatedData: CurrentSessionData = { ...currentData, exercises: updatedExercises };
    current_session$.data.set(updatedData);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    return true;
  };

  const undoLastSet = () => {
    if (!lastSessionSnapshotRef.current) return false;
    current_session$.data.set(lastSessionSnapshotRef.current);
    // Roll back any failPr mutation that accompanied the undone set.
    if (lastWeightsSnapshotRef.current) {
      weights$.set(lastWeightsSnapshotRef.current);
      lastWeightsSnapshotRef.current = null;
    }
    lastSessionSnapshotRef.current = null;
    return true;
  };

  const failPr = (exerciseKey: string) => {
    const w = weights$[exerciseKey].get();
    if (!w) return;
    weights$[exerciseKey].set({ ...w, pr_status: "failed" as const, user_id: auth$.uid.get() } as any);
  };

  const finishWorkout = () => {
    const sessionRow = current_session$.get();
    const cycleState = cycle_state$.get();
    if (!sessionRow?.data || !cycleState) return;

    const currentData = sessionRow.data;

    // Nothing was actually performed (every exercise skipped / zero sets).
    // Treat as a discard: don't write an empty log or advance the cycle, which
    // would consume the training day and penalise still-pending PRs.
    if (countLoggedSets(currentData.exercises) === 0) {
      discardWorkout();
      return;
    }

    const currentWeights = weights$.get() ?? {};
    const uid = auth$.uid.get();

    // batch() groups all observable mutations into a single tick, minimising
    // the window for partial state if the app crashes mid-sequence.
    batch(() => {
      const targets = getSetTargets(currentData, cycleState.is_deload);
      const completed = completedExercises(currentData.exercises, targets, currentWeights);
      completed.forEach((ex) => {
        const w = currentWeights[ex.key];
        if (ex.sets.some(set => set.is_pr)) {
          weights$[ex.key].set({ ...w, pr_status: "succeeded" as const, user_id: uid } as any);
        }
      });

      const workoutLog: WorkoutLogInput = {
        id: Crypto.randomUUID(),
        date: new Date().toISOString().split("T")[0],
        day: currentData.day,
        week: currentData.week,
        cycle: currentData.cycle,
        exercises: completed,
        completed_at: new Date().toISOString(),
      };

      workouts$[workoutLog.id].set({ ...workoutLog, user_id: uid } as any);

      // Advance cycle state
      const newCycleState = advanceCycleState(cycleState);
      const isNewCycle = newCycleState.cycle_number !== cycleState.cycle_number;

      if (isNewCycle) {
        const currentIncrements = increments$.get() ?? {};
        const resetWeights = resetPrsForNewCycle(
          weights$.get() ?? {},
          currentIncrements,
          newCycleState.cycle_number
        );
        for (const [key, newWeight] of Object.entries(resetWeights)) {
          weights$[key].set({ ...newWeight, user_id: uid } as any);
        }
      }

      const existing = cycle_state$.get();
      cycle_state$.set({ ...existing, ...newCycleState } as any);
      current_session$.set(null as any);
    });
  };

  const discardWorkout = () => {
    // Roll back any failPr mutations made during the session so a discarded
    // workout leaves no orphaned "failed" PR status behind.
    const exercises: ExerciseLog[] = current_session$.get()?.data?.exercises ?? [];
    batch(() => {
      for (const ex of exercises) {
        const weight = weights$[ex.key].get();
        if (weight?.pr_status !== "failed") continue;
        // Resuming after closing the app loses the in-memory snapshot.
        // Only roll back a miss from this workout, never a previous failure.
        const missedHere = ex.sets.some(set =>
          set.is_pr && (set.failed || set.reps < ex.reps)
        );
        if (!missedHere) continue;
        const status = sessionStartWeightsRef.current?.[ex.key]?.pr_status ?? "pending";
        weights$[ex.key].set({ ...weight, pr_status: status });
      }
      current_session$.set(null as any);
    });
    sessionStartWeightsRef.current = null;
    lastSessionSnapshotRef.current = null;
    lastWeightsSnapshotRef.current = null;
  };

  return {
    startWorkout,
    logSet,
    undoLastSet,
    failPr,
    finishWorkout,
    discardWorkout,
  };
}
