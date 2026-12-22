import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { usePreparation } from "../src/hooks/usePreparation";
import { nextAfterSet, nextForPair, pendingEntry, usesBarbell } from "../src/dayPlan";
import { DayDashboard, PlanRecovery } from "../src/components/DayDashboard";
import { PairEditor } from "../src/components/PairEditor";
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
import { useLoadFit, useMeasures } from "../src/hooks/useMeasures";
import { countWarmups, planWarmups } from "../src/warmups";
import { colors, typography, spacing, fonts } from "../src/theme";

export default function WorkoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
  const isLoading = !profile?.units;
  const format = useMeasures();
  const fit = useLoadFit();
  const { base, units, display, store } = format;
  const preparation = usePreparation(cycleState, base, !!currentSession);
  const [pairingOpen, setPairingOpen] = useState(false);
  const { startWorkout, changePairs, rememberPosition, markWarmup, swapExercise, logSet, editLiveSet, undoLastSet, failPr, finishWorkout, discardWorkout } = useWorkout();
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
    else if ((remoteReady || offlineWait) && preparation.ready && !preparation.problem) {
      startWorkout(preparation.selected, base);
      hasStartedRef.current = !!current_session$.get()?.data;
    }
  }, [localReady, remoteReady, offlineWait, isLoading, currentSession, cycleState, startWorkout,
    preparation.ready, preparation.problem, preparation.selected, base]);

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
  const finishedLift = currentSetIndex >= totalSets;

  // Target weight for current exercise
  const target =
    currentExercise && cycleState
      ? (currentExercise.replaces ? currentExercise.startingWeight : undefined)
        ?? getTargetWeight(currentExercise.key, weights, cycleState, layoff.factor, fit)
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
  const isBarbell = !!currentExercise && usesBarbell(currentExercise);
  const last = currentExercise?.sets[currentSetIndex - 1];
  const pending = currentExercise && pendingEntry(currentExercise, currentExerciseIndex, position, target);
  const load = display(pending?.load ?? 0);
  const reps = pending?.reps ?? 0;
  const partner = currentSession && !finishedLift
    ? nextForPair(currentSession, targets, currentExerciseIndex, skipped) : undefined;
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
    if (!cycleState || !currentSession || !currentExercise || finishedLift) return;
    const now = Date.now();
    if (now - lastTapAt.current < 500) return;
    const weight = store(set.weight, draft?.load, target, last?.weight, currentExercise.startingWeight);
    const goal = isPrAttempt ? weights[currentExercise.key]?.pr ?? undefined : undefined;
    const { seconds } = liftRest(gym, currentExercise, profile);
    const route = nextAfterSet(currentSession, targets, position, seconds);
    const next = positionAfterSet(position, route.index !== currentExerciseIndex, route.index, route.seconds, now);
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
    celebrateSave(finishWorkout(fit));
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

  if (!currentSession && preparation.problem) {
    return (
      <View style={styles.loadingContainer}>
        <PlanRecovery retry={preparation.retry} reset={preparation.useDefault} />
      </View>
    );
  }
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
        <DayDashboard session={currentSession} targets={targets} position={position} elapsed={elapsedTime} />
        <LiftRest key={currentExercise.key} lift={currentExercise}
          deferred={!!partner && !partner.rest} upcoming={!finishedLift && (timer.isRunning || timer.isComplete)} />
        <TouchableOpacity accessibilityLabel="Manage supersets" accessibilityRole="button"
          onPress={() => setPairingOpen(true)} style={styles.discardActive}>
          <Text style={styles.pairText}>{currentSession.pairs?.length ? "PAIRS" : "PAIR"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={confirmDiscard} accessibilityLabel="Discard workout"
          accessibilityRole="button" style={styles.discardActive}>
          <Text style={styles.discardActiveText}>DISCARD</Text>
        </TouchableOpacity>
      </View>
      {pairingOpen && (
        <PairEditor session={currentSession} targets={targets} onClose={() => setPairingOpen(false)}
          onSave={pairs => changePairs(currentSession.started_at, pairs)} />
      )}

      <ExerciseProgressStrip
        exercises={exercises}
        pairs={currentSession.pairs}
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
          liftKey={currentExercise.key}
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
          load: store(value, draft?.load, target, last?.weight, currentExercise.startingWeight), ...(count != null ? { reps: count } : {}),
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
        pairedNext={partner ? `${partner.rest && liftRest(gym, currentExercise, profile).seconds ? "After rest" : "No rest"} → ${exercises[partner.index].name}` : undefined}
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
    paddingLeft: 10, paddingRight: 4, gap: 3, minHeight: 46,
  },
  discardActive: {
    minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 4,
  },
  pairText: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12 },
  discardActiveText: { color: colors.textSecondary, fontFamily: fonts.mono, fontSize: 11 },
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
