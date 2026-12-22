import { useRef } from "react";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { batch } from "@legendapp/state";
import { CurrentSessionData, WorkoutPosition, ExerciseLog, SessionExercise, SetLog, WorkoutLogInput, WorkoutLogRow, ProgramExercise, ExerciseWeightInput, CycleStateInput } from "../types";
import { getProgramDay, getSetsForWeek } from "../program";
import { pairsAfterSet, plannedSession, validPairs, type DayPlan } from "../dayPlan";
import type { LiftPair, Units } from "../types";
import { changeMovement, earlierCount, scheduledKey, type SwapChoice } from "../swaps";
import { reviewExercises, getSetTargets } from "../workoutProgress";
import { advanceCycleState, resetPrsForNewCycle, returnCycle } from "./useCycleState";
import { weights$, cycle_state$, current_session$, increments$, workouts$ } from "../lib/store";
import { correctLiveSet, correctSavedSet, type SetChange } from "../setCorrections";
import { workoutRecords } from "../records";
import { countWarmups, type WarmupPlan } from "../warmups";
import { localDay, toDate, workoutDay } from "../utils/date";
import type { LoadFit } from "../layoffReturn";
import { auth$ } from "../lib/auth";

export { getTargetWeight } from "../targets";

export function getTargetSets(
  exerciseKey: string,
  cycleState: CycleStateInput,
  programExercises: ProgramExercise[]
): number {
  const exercise = programExercises.find((e) => e.key === exerciseKey);
  if (!exercise) return 0;
  return getSetsForWeek(exercise, cycleState.week_number, cycleState.is_deload);
}

export function countLoggedSets(exercises: SessionExercise[]): number {
  return exercises.reduce((sum, ex) => sum + ex.sets.length + earlierCount(ex), 0);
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

function ownSession(startedAt?: string) {
  const row = current_session$.get();
  if (!row?.data || !row.id || row.id !== auth$.uid.get()) return;
  if (startedAt && new Date(row.data.started_at).getTime() !== new Date(startedAt).getTime()) return;
  return row;
}

type SavedWorkout = WorkoutLogInput & { user_id: string; deleted?: boolean };

function savedWorkouts(uid: string | null | undefined) {
  return (Object.values(workouts$.get() ?? {}) as SavedWorkout[])
    .filter(w => w && w.user_id === uid && !w.deleted);
}

export function useWorkout() {
  const lastSessionSnapshotRef = useRef<CurrentSessionData | null>(null);
  // weights$ snapshots so a mid-session failPr write can be rolled back:
  //   - lastWeightsSnapshotRef: weights before the most recent logSet (undo)
  //   - sessionStartWeightsRef: weights when the session began (discard)
  const lastWeightsSnapshotRef = useRef<Record<string, ExerciseWeightInput> | null>(null);
  const sessionStartWeightsRef = useRef<Record<string, ExerciseWeightInput> | null>(null);

  const startWorkout = (plan?: DayPlan, base: Units = "lb") => {
    const saved = cycle_state$.get();
    if (!saved || saved.id !== auth$.uid.get() || current_session$.get()?.data) return;

    // Today shows week 1 after a long break (useTrainingCycle). Beginning
    // that workout is what moves the saved plan there.
    const cycleState = returnCycle(saved, savedWorkouts(saved.id).map(workoutDay), toDate(localDay(new Date())));
    const currentWeights = weights$.get() ?? {};
    const prepared = plan && plannedSession(cycleState, base, plan);
    if (plan && !prepared) return;
    sessionStartWeightsRef.current = { ...currentWeights };
    const sessionData: CurrentSessionData = {
      ...(prepared ?? {
        day: cycleState.next_day, week: cycleState.week_number, cycle: cycleState.cycle_number,
        exercises: buildSessionExercises(cycleState, currentWeights),
      }),
      started_at: new Date().toISOString(),
    };
    batch(() => {
      if (cycleState !== saved) cycle_state$.set(cycleState as any);
      current_session$.set({ id: saved.id, data: sessionData } as any);
    });
  };

  function changePairs(startedAt: string, pairs: LiftPair[]) {
    const session = ownSession(startedAt)?.data as CurrentSessionData | undefined;
    if (!session || !validPairs(pairs, session.exercises.map(scheduledKey))) return false;
    current_session$.data.set({ ...session, pairs });
    // Undoing the last set should preserve a later pairing decision.
    if (lastSessionSnapshotRef.current?.started_at === startedAt) {
      const before = lastSessionSnapshotRef.current;
      lastSessionSnapshotRef.current = { ...before, pairs: pairs.map(pair =>
        before.pairs?.find(p => p.first === pair.first && p.second === pair.second && p.restEach === pair.restEach)
          ?? pair) };
    }
    return true;
  }

  function rememberPosition(startedAt: string, position: WorkoutPosition) {
    const active = ownSession(startedAt);
    if (!active) return false;
    current_session$.data.set({ ...active.data, position });
    return true;
  }

  function markWarmup(
    startedAt: string, slot: number, key: string, plan: WarmupPlan, expected: number, delta: 1 | -1,
  ) {
    const session = ownSession(startedAt)?.data as CurrentSessionData | undefined;
    const lift = session?.exercises[slot];
    if (!session || !lift || lift.key !== key || lift.sets.length ||
        session.position?.review || (session.position && session.position.index !== slot)) return false;
    const current = countWarmups(plan, session.warmups?.[key]);
    const count = current + delta;
    if (current !== expected || count < 0 || count > plan.total) return false;
    const warmups = { ...session.warmups, [key]: { plan: plan.id, count } };
    current_session$.data.set({ ...session, warmups });
    return true;
  }

  const swapExercise = (
    index: number, expectedKey: string, choice: SwapChoice, store?: (value: number) => number,
  ): boolean => {
    const session = ownSession()?.data as CurrentSessionData | undefined;
    const cycle = cycle_state$.get();
    if (!session || !cycle) return false;
    const active = session.exercises[index];
    if (!active || active.key !== expectedKey ||
        active.sets.length >= getSetTargets(session, cycle.is_deload)[index]) return false;
    const changed = changeMovement(active, choice);
    if (!changed) return false;
    // Validate the typed load in the selected units before converting. A
    // returning movement already has its original weight in storage units.
    if (store && changed.startingWeight != null && !changed.sets.length) {
      changed.startingWeight = store(changed.startingWeight);
    }
    const exercises = session.exercises.map((ex, i) => i === index ? changed : ex);
    const position = session.position && { ...session.position, draft: undefined };
    current_session$.data.set({ ...session, exercises, position });
    // An undo snapshot from a previous movement could erase the swap.
    lastSessionSnapshotRef.current = null;
    lastWeightsSnapshotRef.current = null;
    return true;
  };

  const logSet = (
    exerciseIndex: number, set: SetLog, expectedIndex?: number, expectedKey?: string, goal?: number,
    position?: WorkoutPosition,
  ): boolean => {
    const currentData = ownSession()?.data as CurrentSessionData | undefined;
    const cycle = cycle_state$.get();
    if (!currentData || !cycle) return false;
    const exercise = currentData.exercises[exerciseIndex];
    if (!exercise || (expectedKey && exercise.key !== expectedKey)) return false;

    // Never turn navigation, a stale screen or an extra tap into another set.
    if (expectedIndex !== undefined && expectedIndex !== exercise.sets.length) return false;
    const targets = getSetTargets(currentData, cycle.is_deload);
    const limit = targets[exerciseIndex];
    if (exercise.sets.length >= limit || !Number.isSafeInteger(set.reps) || set.reps < 0 ||
        (set.reps === 0 && !set.failed) || !Number.isFinite(set.weight) || set.weight < 0) return false;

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
      const entry = exercise.replaces || earlierCount(exercise) > 0 ? { ...set, is_pr: false } : set;
      return { ...ex, sets: [...ex.sets, entry] };
    });

    const attempt = goal ?? (set.is_pr ? weights$[exercise.key].get()?.pr : null);
    const updatedData: CurrentSessionData = {
      ...currentData, exercises: updatedExercises, ...(position ? { position } : {}),
      ...(currentData.pairs?.length ? { pairs: pairsAfterSet(currentData, targets, exerciseIndex) } : {}),
      ...(!exercise.replaces && attempt != null
        ? { attempts: { ...currentData.attempts, [exercise.key]: attempt } } : {}),
    };
    current_session$.data.set(updatedData);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    return true;
  };

  function editLiveSet(startedAt: string, slot: number, change: SetChange, allowAttempt: boolean) {
    const current = ownSession(startedAt);
    if (!current) return false;
    const weight = weights$[change.key].get();
    const result = correctLiveSet(current.data, slot, change, weight, allowAttempt);
    if (!result) return false;
    // An old undo snapshot would put the typo back.
    lastSessionSnapshotRef.current = null;
    lastWeightsSnapshotRef.current = null;
    batch(() => {
      current_session$.data.set(result.data);
      if (weight && result.status && weight.pr_status !== result.status) {
        weights$[change.key].set({ ...weight, pr_status: result.status, user_id: current.id });
      }
    });
    return true;
  }

  const undoLastSet = () => {
    if (!lastSessionSnapshotRef.current) return false;
    const previous = lastSessionSnapshotRef.current;
    const active = ownSession(previous.started_at);
    if (!active) return false;
    // A lifter may type the partner's next weight before pressing Undo.
    // Reopen the undone set but retain unlogged entries for every other lift.
    const original = previous.position;
    const latest = active.data.position;
    const drafts = { ...original?.otherDrafts, ...latest?.otherDrafts };
    if (latest?.draft) drafts[latest.index] = latest.draft;
    const index = original?.index ?? previous.exercises.findIndex((ex, i) =>
      ex.sets.length < active.data.exercises[i].sets.length);
    delete drafts[index];
    const position = original && { ...original, rest: undefined };
    current_session$.data.set({
      ...previous, warmups: active.data.warmups,
      position: Object.keys(drafts).length && index >= 0
        ? { index, skipped: [], review: false, ...position, otherDrafts: drafts }
        : position,
    });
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

  // `fit` keeps an end-of-cycle weight drop on a load the lifter can make.
  const finishWorkout = (fit?: LoadFit) => {
    const sessionRow = ownSession();
    const cycleState = cycle_state$.get();
    if (!sessionRow?.data || !cycleState) return;

    const currentData: CurrentSessionData = sessionRow.data;

    // Nothing was actually performed (every exercise skipped / zero sets).
    // Treat as a discard: don't write an empty log or advance the cycle, which
    // would consume the training day and penalise still-pending PRs.
    if (countLoggedSets(currentData.exercises) === 0) {
      discardWorkout();
      return;
    }

    const currentWeights = weights$.get() ?? {};
    const uid = auth$.uid.get();

    const targets = getSetTargets(currentData, cycleState.is_deload);
    const { completed, recordTargets } = reviewExercises(currentData.exercises, targets, currentWeights);
    const previous = savedWorkouts(uid);
    const records = workoutRecords(completed, recordTargets, previous);
    const id = Crypto.randomUUID();

    // batch() groups all observable mutations into a single tick, minimising
    // the window for partial state if the app crashes mid-sequence.
    batch(() => {
      // Only program attempts advance the plan. A history best is display-only.
      completed.forEach((ex) => {
        const w = currentWeights[ex.key];
        if (!ex.replaces && ex.sets.some(set => set.is_pr)) {
          weights$[ex.key].set({ ...w, pr_status: "succeeded" as const, user_id: uid } as any);
        }
      });

      const finished = new Date();
      const workoutLog: WorkoutLogInput = {
        id,
        date: localDay(finished),
        day: currentData.day,
        week: currentData.week,
        cycle: currentData.cycle,
        exercises: records.exercises.map((ex, i) => {
          const goal = currentData.attempts?.[ex.key];
          return {
            ...ex, planned_sets: recordTargets[i],
            ...(goal == null || ex.replaces ? {} : { program_goal: goal }),
          };
        }).filter(ex => ex.sets.length > 0 || !ex.replaces),
        completed_at: finished.toISOString(),
      };

      // Use the existing exercises JSON for one session timestamp. The
      // sync engine reserves created_at to distinguish inserts from edits.
      const first = workoutLog.exercises[0];
      if (first) first.session_started_at = currentData.started_at;
      workouts$[workoutLog.id].set({ ...workoutLog, user_id: uid } as any);

      // Advance cycle state
      const newCycleState = advanceCycleState(cycleState);
      const isNewCycle = newCycleState.cycle_number !== cycleState.cycle_number;

      if (isNewCycle) {
        const currentIncrements = increments$.get() ?? {};
        const resetWeights = resetPrsForNewCycle(
          weights$.get() ?? {},
          currentIncrements,
          newCycleState.cycle_number,
          fit
        );
        for (const [key, newWeight] of Object.entries(resetWeights)) {
          weights$[key].set({ ...newWeight, user_id: uid } as any);
        }
      }

      const existing = cycle_state$.get();
      cycle_state$.set({ ...existing, ...newCycleState } as any);
      current_session$.set(null as any);
    });
    return { id, wins: records.wins };
  };

  const discardWorkout = () => {
    // Roll back any failPr mutations made during the session so a discarded
    // workout leaves no orphaned "failed" PR status behind.
    const session = ownSession();
    if (!session) return;
    const active: SessionExercise[] = session.data.exercises;
    const exercises = active.flatMap(ex => [...(ex.earlier ?? []), ex]);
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
    changePairs,
    rememberPosition,
    markWarmup,
    swapExercise,
    logSet,
    editLiveSet,
    undoLastSet,
    failPr,
    finishWorkout,
    discardWorkout,
  };
}

export function editSavedSet(id: string, change: SetChange) {
  const uid = auth$.uid.get();
  if (!uid) return false;
  const changes = correctSavedSet(Object.values(workouts$.get() ?? {}) as WorkoutLogRow[], uid, id, change);
  if (!changes) return false;
  batch(() => {
    for (const row of changes) workouts$[row.id].exercises.set(row.exercises);
  });
  return true;
}
