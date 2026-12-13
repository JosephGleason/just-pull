import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useWorkout, getTargetWeight } from "../src/hooks/useWorkout";
import { advancePosition, openLift, positionAfterSet, resumePosition } from "../src/resume";
import { syncState } from "@legendapp/state";
import { useTimer } from "../src/hooks/useTimer";
import { useTrainingCycle, useExerciseWeights } from "../src/hooks/useTrainingPlan";
import { useSelector } from "@legendapp/state/react";
import { profile$, current_session$, increments$ } from "../src/lib/store";
import {
  reviewExercises,
  getSetTargets,
  lastPerformances,
  nextUnfinished,
} from "../src/workoutProgress";
import { earlierCount, type SwapChoice } from "../src/swaps";
import { useGym, usePlates } from "../src/hooks/useGym";
import { liftRest } from "../src/liftRest";
import { LiftRest } from "../src/components/LiftRest";
import { formatPlatesPerSide } from "../src/utils/plates";
import { useToday, useWorkoutHistory } from "../src/hooks/useWorkoutHistory";
import { elapsedClock, elapsedSeconds, toDate } from "../src/utils/date";
import { computeLayoffReturn } from "../src/layoffReturn";
import { setLabel } from "../src/setEntry";
import { SetEditor } from "../src/components/SetEditor";
import { SetLogger } from "../src/components/SetLogger";
import { RestTimer } from "../src/components/RestTimer";
import { ExerciseProgressStrip } from "../src/components/ExerciseProgressStrip";
import { workoutRecords } from "../src/records";
import { celebrateSave } from "../src/components/RecordCelebration";
import { WorkoutSummary } from "../src/components/WorkoutSummary";
import {
  SetLog,
  ExerciseLog,
  WorkoutPosition,
  CurrentSessionData,
  CurrentSessionRow,
  ProfileRow,
} from "../src/types";
import { volume } from "../src/measures";
import { useMeasures } from "../src/hooks/useMeasures";
import { countWarmups, planWarmups } from "../src/warmups";
import { colors, typography, spacing, fonts } from "../src/theme";

export default function WorkoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const narrowStatus = width / fontScale < 310;
  const sessionRow = useSelector(current_session$) as CurrentSessionRow | null;
  const currentSession: CurrentSessionData | null = sessionRow?.data ?? null;
  const cycleState = useTrainingCycle();
  const weights = useExerciseWeights();
  const profile = useSelector(profile$) as ProfileRow | undefined;
  const history = useWorkoutHistory();
  const today = useToday();
  const layoff = useMemo(
    () => computeLayoffReturn(history.map(w => w.date), toDate(today)),
    [history, today]
  );
  const isLoading = !profile;
  const { startWorkout, rememberPosition, markWarmup, swapExercise, logSet, editLiveSet, undoLastSet, failPr, finishWorkout, discardWorkout } = useWorkout();
  const hasStartedRef = useRef(false);
  const localReady = useSelector(() => syncState(current_session$).isPersistLoaded.get());
  const remoteReady = useSelector(() => syncState(current_session$).isLoaded.get());
  const [offlineWait, setOfflineWait] = useState(false);
  const [undo, setUndo] = useState<{ message: string; run: () => void } | null>(null);
  const [editing, setEditing] = useState<{
    startedAt: string; slot: number; lifts: ExerciseLog[]; goal?: number;
  } | null>(null);
  const [elapsedTime, setElapsedTime] = useState("");

  const targets = useMemo(
    () => (currentSession ? getSetTargets(currentSession, cycleState?.is_deload ?? false) : []),
    [currentSession, cycleState?.is_deload]
  );

  const position = resumePosition(currentSession, targets);
  const { index: currentExerciseIndex, review: isComplete, draft } = position;
  const skipped = new Set(position.skipped);

  function remember(next: WorkoutPosition) {
    return !!currentSession && rememberPosition(currentSession.started_at, next);
  }
  const timer = useTimer({ rest: position.rest, change: rest => remember({ ...position, rest }) });

  // Load the saved increases early. The last day of a cycle needs them
  // even if the lifter has never opened the targets preview on this phone.
  useEffect(() => { increments$.get(); }, []);

  // A slow phone must finish reading the on-device session before anything
  // can replace it. Give the cloud a chance to return one on a new phone.
  useEffect(() => {
    if (!localReady || remoteReady || currentSession) return;
    const id = setTimeout(() => setOfflineWait(true), 2500);
    return () => clearTimeout(id);
  }, [localReady, remoteReady, currentSession]);

  useEffect(() => {
    if (!localReady || isLoading || !cycleState || hasStartedRef.current) return;
    if (currentSession) hasStartedRef.current = true;
    else if (remoteReady || offlineWait) {
      hasStartedRef.current = true;
      startWorkout();
    }
  }, [localReady, remoteReady, offlineWait, isLoading, currentSession, cycleState, startWorkout]);

  // Elapsed workout time
  useEffect(() => {
    if (!currentSession?.started_at) return;
    const update = () => {
      setElapsedTime(elapsedClock(elapsedSeconds(currentSession.started_at)));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [currentSession?.started_at]);

  const exercises = currentSession?.exercises ?? [];
  const currentExercise = exercises[currentExerciseIndex];
  const currentSetIndex = currentExercise?.sets.length ?? 0;
  const totalSets = targets[currentExerciseIndex] ?? 0;
  const format = useMeasures();
  const { units, display, store } = format;
  const finishedLift = currentSetIndex >= totalSets;

  // Target weight for current exercise
  const target =
    currentExercise && cycleState
      ? currentExercise.startingWeight ?? getTargetWeight(currentExercise.key, weights, cycleState, layoff.factor)
      : 0;

  const targetWeight = display(target);

  // Is this a PR attempt?  Never while easing back from a layoff — you're
  // rebuilding at reduced load, not chasing a new max.
  const isPrAttempt =
    !layoff.active &&
    currentExercise && !currentExercise.replaces && !earlierCount(currentExercise) &&
    cycleState !== null &&
    cycleState.cycle_number > 1 &&
    currentExercise?.type !== "black" &&
    weights[currentExercise?.key]?.pr_status === "pending";

  const exerciseKey = currentExercise?.key;
  const previous = useMemo(
    () => (exerciseKey ? lastPerformances(history, exerciseKey).map(row => ({
      ...row, sets: row.sets.map(set => ({ ...set, weight: display(set.weight) })),
    })) : []),
    [history, exerciseKey, display]
  );

  const isChinups = currentExercise?.key.startsWith("chinups") ?? false;
  const { gym } = useGym();
  const { rack, calculate, ready: rackReady } = usePlates(units);
  const isBarbell = !isChinups && !currentExercise?.replaces && currentExercise?.type !== "black";
  const last = currentExercise?.sets[currentSetIndex - 1];
  const startingLoad = last && !last.failed && last.reps >= currentExercise.reps ? display(last.weight) : targetWeight;
  const load = draft?.load != null ? display(draft.load) : startingLoad;
  const reps = draft?.reps ?? currentExercise?.reps ?? 0;
  function updateDraft(change: { load?: number; reps?: number }) {
    const fresh = current_session$.get()?.data as CurrentSessionData | undefined;
    if (!fresh) return;
    const latest = resumePosition(fresh, targets);
    const selected = fresh.exercises[latest.index];
    if (latest.index !== currentExerciseIndex || latest.review || selected?.key !== currentExercise.key ||
        selected.sets.length !== currentSetIndex) return;
    remember({ ...latest, draft: {
      key: currentExercise.key, setIndex: currentSetIndex, ...latest.draft, ...change,
    } });
  }
  const warmup = useMemo(() =>
    currentSetIndex === 0 && isBarbell && rackReady
      ? planWarmups(load, reps, units, rack.bar, calculate) : null,
  [currentSetIndex, isBarbell, rackReady, load, reps, units, rack.bar, calculate]);
  const checked = warmup ? countWarmups(warmup, currentSession?.warmups?.[currentExercise.key]) : 0;
  const plan = isBarbell && rackReady ? calculate(load) : null;
  const plates = plan?.available ? formatPlatesPerSide(plan.plates) : "";
  const nextIndex = nextUnfinished(exercises, targets, currentExerciseIndex, skipped);

  function openEditor(slot: number, key?: string) {
    if (!currentSession) return;
    const active = currentSession.exercises[slot];
    const rows = [...(active.earlier ?? []), active].filter(ex => !key || ex.key === key);
    const original = rows.find(ex => !ex.replaces);
    const goal = original ? currentSession.attempts?.[original.key] ?? weights[original.key]?.pr : null;
    setEditing({ startedAt: currentSession.started_at, slot, goal: goal ?? undefined,
      lifts: rows.map(ex => ({ ...ex, sets: ex.sets.map(s => ({ ...s })) })) });
  }

  const editor = editing && (
    <SetEditor lifts={editing.lifts} goal={editing.goal}
      onClose={() => setEditing(null)}
      onSave={change => {
        if (!editLiveSet(editing.startedAt, editing.slot, change, !layoff.active)) return false;
        setUndo(null);
        return true;
      }} />
  );

  function navigateTo(index: number) {
    if (exercises[index]) remember(openLift(position, index));
  }

  function handleSwap(choice: SwapChoice) {
    if (!swapExercise(currentExerciseIndex, currentExercise.key, choice, store)) return false;
    setUndo(null);
    return true;
  }

  function moveOn() {
    remember(advancePosition(position, nextIndex));
  }

  function skipExercise() {
    if (!remember(advancePosition(position, nextIndex, true))) return;
    setUndo({
      message: `Skipped ${currentExercise.name}`,
      run: () => remember(position),
    });
  }

  // Keep the guard on this screen so it also covers transitions between lifts.
  const lastTapAt = useRef(0);
  function handleCompleteSet(set: SetLog) {
    if (!cycleState || !currentExercise || finishedLift) return;
    const now = Date.now();
    if (now - lastTapAt.current < 500) return;
    const weight = store(set.weight, target, last?.weight);
    const goal = isPrAttempt ? weights[currentExercise.key]?.pr ?? undefined : undefined;
    const { seconds } = liftRest(gym, currentExercise, profile);
    const next = positionAfterSet(position, currentSetIndex + 1 >= totalSets, nextIndex, seconds, now);
    if (!logSet(currentExerciseIndex, { ...set, weight }, currentSetIndex, currentExercise.key, goal, next)) return;
    lastTapAt.current = now;

    const missed = set.failed || set.reps < currentExercise.reps;
    if (isPrAttempt && set.is_pr && missed) failPr(currentExercise.key);

    setUndo({
      message: `${currentExercise.name} · ${setLabel(currentExercise, set.weight, units, set.reps)}${set.failed ? " · Failed" : ""}`,
      run: () => {
        if (undoLastSet()) lastTapAt.current = 0;
      },
    });
  }

  const undoBar = undo && (
    <View style={styles.undoToast}>
      <Text style={styles.undoText}>{undo.message}</Text>
      <TouchableOpacity
        onPress={() => {
          undo.run();
          setUndo(null);
        }}
        style={styles.undoButton}
        accessibilityLabel="Undo"
        accessibilityRole="button"
      >
        <Text style={styles.undoButtonText}>UNDO</Text>
      </TouchableOpacity>
    </View>
  );

  const handleFinish = () => {
    celebrateSave(finishWorkout());
    router.replace("/(tabs)");
  };

  const handleDiscard = () => {
    discardWorkout();
    router.replace("/(tabs)");
  };

  // Discard from the active screen, gated behind a confirm so it isn't a
  // fat-finger hazard.  discardWorkout() clears the session without advancing
  // the cycle or writing a log.
  const confirmDiscard = () => {
    if (Platform.OS === "web") {
      if (window.confirm("Discard workout? Your progress this session will be lost.")) {
        handleDiscard();
      }
    } else {
      Alert.alert("Discard Workout", "Your progress this session will be lost.", [
        { text: "Cancel", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => handleDiscard() },
      ]);
    }
  };

  // Loading state
  if (isLoading || !currentSession || !cycleState) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.loadingText}>Preparing workout...</Text>
      </View>
    );
  }

  // Summary screen
  if (isComplete) {
    const { completed, recordTargets, displayTargets, positions } = reviewExercises(exercises, targets, weights);
    const preview = workoutRecords(completed, recordTargets, history);
    return (
      <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <WorkoutSummary
          exercises={preview.exercises.map(format.lift)}
          units={units}
          elapsed={elapsedTime}
          totalVolume={display(volume(preview.exercises))}
          targets={displayTargets}
          onResume={index => navigateTo(positions[index])}
          onEdit={index => openEditor(positions[index], completed[index].key)}
          onFinish={handleFinish}
          onDiscard={confirmDiscard}
          isFirstWorkout={history.length === 0}
        />
        {undoBar}
        {editor}
      </View>
    );
  }

  // Active set logging
  if (!currentExercise) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.statusStrip}>
        <View style={styles.live}>
          <Text style={styles.statusLabel} accessibilityLabel="Live workout">{narrowStatus ? "●" : "● LIVE"}</Text>
          {elapsedTime ? <Text style={styles.elapsedTime} numberOfLines={1} adjustsFontSizeToFit>{elapsedTime}</Text> : null}
        </View>
        <LiftRest key={currentExercise.key} lift={currentExercise} upcoming={!finishedLift && (timer.isRunning || timer.isComplete)} />
        <View>
          <TouchableOpacity
            onPress={confirmDiscard}
            accessibilityLabel="Discard workout"
            accessibilityRole="button"
            style={styles.discardActive}
          >
            <Text style={styles.discardActiveText}>DISCARD</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ExerciseProgressStrip
        exercises={exercises}
        targets={targets}
        currentIndex={currentExerciseIndex}
        skipped={skipped}
        onNavigateTo={navigateTo}
      />

      {(timer.isRunning || timer.isComplete) && (
        <RestTimer
          endAt={timer.endAt}
          secondsLeft={timer.secondsLeft}
          totalDuration={timer.totalDuration}
          isComplete={timer.isComplete}
          progress={timer.progress}
          onDismiss={timer.dismiss}
          onAdjust={timer.adjust}
          nextExercise={currentExercise.name}
          prescription={
            finishedLift
              ? "All sets logged"
              : `Set ${currentSetIndex + 1}/${totalSets} · ${setLabel(currentExercise, load, units, reps)}${currentExercise.type === "black" ? "+" : ""}`
          }
          plates={!finishedLift && plates ? `${plates} ${units} per side` : null}
        />
      )}

      <SetLogger
        key={`${currentExercise.key}:${currentSetIndex}:${targetWeight}:${units}`}
        exercise={format.slot(currentExercise)}
        totalSets={totalSets}
        weight={targetWeight}
        currentWeight={load}
        setWeight={(value, count) => updateDraft({
          load: store(value, target, last?.weight), ...(count != null ? { reps: count } : {}),
        })}
        reps={reps}
        setReps={value => updateDraft({ reps: value })}
        isBarbell={isBarbell}
        isPrAttempt={isPrAttempt}
        previous={previous}
        warmup={warmup}
        checked={checked}
        onWarmup={delta => !!warmup && markWarmup(currentSession.started_at, currentExerciseIndex,
          currentExercise.key, warmup, checked, delta)}
        units={units}
        isChinups={isChinups}
        onComplete={handleCompleteSet}
        onSwap={handleSwap}
        onSkip={skipExercise}
        onEdit={() => openEditor(currentExerciseIndex)}
        onNext={moveOn}
        nextExercise={exercises[nextIndex]?.name}
      />
      {undoBar}
      {editor}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    color: colors.textSecondary,
    ...typography.body,
    marginTop: spacing.md,
  },
  statusStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    gap: 6,
    minHeight: 44,
  },
  statusLabel: {
    color: colors.accent,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
  },
  elapsedTime: {
    flexShrink: 1,
    color: "#B9B4AA",
    fontFamily: fonts.mono,
    fontSize: 11,
    textAlign: "right",
  },
  live: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  discardActive: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  discardActiveText: {
    color: colors.textSecondary,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
  },
  undoToast: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  undoText: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  undoButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    gap: 6,
    minHeight: 44,
    justifyContent: "center",
  },
  undoButtonText: {
    color: colors.accent,
    fontFamily: fonts.display,
    fontSize: 16,
  },
});
