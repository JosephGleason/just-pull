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
import { useWorkout, getTargetWeight } from "../src/hooks/useWorkout";
import { useTimer } from "../src/hooks/useTimer";
import { useTrainingCycle, useExerciseWeights } from "../src/hooks/useTrainingPlan";
import { useSelector } from "@legendapp/state/react";
import { profile$, current_session$ } from "../src/lib/store";
import {
  reviewExercises,
  getSetTargets,
  lastPerformances,
  nextUnfinished,
} from "../src/workoutProgress";
import { earlierCount, type SwapChoice } from "../src/swaps";
import { usePlates } from "../src/hooks/useGym";
import { formatPlatesPerSide } from "../src/utils/plates";
import { useToday, useWorkoutHistory } from "../src/hooks/useWorkoutHistory";
import { toDate } from "../src/utils/date";
import { computeLayoffReturn } from "../src/layoffReturn";
import { SetLogger } from "../src/components/SetLogger";
import { RestTimer } from "../src/components/RestTimer";
import { ExerciseProgressStrip } from "../src/components/ExerciseProgressStrip";
import { workoutRecords } from "../src/records";
import { celebrateSave } from "../src/components/RecordCelebration";
import { WorkoutSummary } from "../src/components/WorkoutSummary";
import {
  SetLog,
  CurrentSessionData,
  CurrentSessionRow,
  ProfileRow,
} from "../src/types";
import { generateWarmupSets } from "../src/hooks/useWarmup";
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
  const isLoading = !profile;
  const { startWorkout, swapExercise, logSet, undoLastSet, failPr, finishWorkout, discardWorkout } = useWorkout();
  const timer = useTimer();

  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(() => new Set());
  const [isComplete, setIsComplete] = useState(false);
  const hasStartedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [undo, setUndo] = useState<{ message: string; run: () => void } | null>(null);
  const [elapsedTime, setElapsedTime] = useState("");

  const targets = useMemo(
    () => (currentSession ? getSetTargets(currentSession, cycleState?.is_deload ?? false) : []),
    [currentSession, cycleState?.is_deload]
  );

  // Wait for current_session$ to hydrate before deciding whether to resume or
  // start fresh.  We set ready=true as soon as the observable has a non-undefined
  // value (session exists → resume it) or after a 2-second ceiling (no session →
  // start new).  This replaces the old fixed 500ms timeout that could race against
  // slow AsyncStorage / Supabase hydration and accidentally discard a mid-crash
  // session.
  useEffect(() => {
    // If current_session$ already has a value, we're ready immediately.
    if (current_session$.get() !== undefined) {
      setReady(true);
      return;
    }

    let cancelled = false;

    // Watch for session hydration reactively.
    const dispose = current_session$.onChange(() => {
      if (!cancelled) {
        cancelled = true;
        dispose();
        setReady(true);
      }
    });

    // Safety ceiling: don't wait forever if there truly is no session.
    const timeout = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        dispose();
        setReady(true);
      }
    }, 2000);

    return () => {
      cancelled = true;
      dispose();
      clearTimeout(timeout);
    };
  }, []);

  // Start or resume workout on mount
  useEffect(() => {
    if (!ready || isLoading || !cycleState || hasStartedRef.current) return;

    if (currentSession) {
      // Resume: find where we left off
      hasStartedRef.current = true;
      const first = nextUnfinished(currentSession.exercises, targets, -1);
      if (first === -1) setIsComplete(true);
      else setCurrentExerciseIndex(first);
    } else {
      hasStartedRef.current = true;
      startWorkout();
    }
  }, [ready, isLoading, currentSession, cycleState, targets, startWorkout]);

  // Elapsed workout time
  useEffect(() => {
    if (!currentSession?.started_at) return;
    const update = () => {
      const ms = Date.now() - new Date(currentSession.started_at).getTime();
      const totalSec = Math.floor(ms / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      setElapsedTime(
        h > 0
          ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
          : `${m}:${String(s).padStart(2, "0")}`
      );
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [currentSession?.started_at]);

  const exercises = currentSession?.exercises ?? [];
  const currentExercise = exercises[currentExerciseIndex];
  const currentSetIndex = currentExercise?.sets.length ?? 0;
  const totalSets = targets[currentExerciseIndex] ?? 0;
  const units = profile?.units ?? "lb";
  const finishedLift = currentSetIndex >= totalSets;

  // Target weight for current exercise
  const targetWeight =
    currentExercise && cycleState
      ? currentExercise.startingWeight ?? getTargetWeight(currentExercise.key, weights, cycleState, layoff.factor)
      : 0;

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
    () => (exerciseKey ? lastPerformances(history, exerciseKey) : []),
    [history, exerciseKey]
  );

  const isChinups = currentExercise?.key.startsWith("chinups") ?? false;
  const { rack, calculate, ready: rackReady } = usePlates(units);
  const isBarbell = !isChinups && !currentExercise?.replaces && currentExercise?.type !== "black";
  const [draft, setDraft] = useState<{ key: string; index: number; load: number } | null>(null);
  const last = currentExercise?.sets[currentSetIndex - 1];
  const startingLoad = last && !last.failed && last.reps >= currentExercise.reps ? last.weight : targetWeight;
  const load = draft?.key === exerciseKey && draft?.index === currentSetIndex ? draft.load : startingLoad;
  const warmupSets =
    currentSetIndex === 0 && isBarbell && rackReady ? generateWarmupSets(load, rack.bar, calculate) : [];
  const plan = isBarbell && rackReady ? calculate(load) : null;
  const plates = plan?.available ? formatPlatesPerSide(plan.plates) : "";
  const nextIndex = nextUnfinished(exercises, targets, currentExerciseIndex, skipped);

  function navigateTo(index: number) {
    if (!exercises[index]) return;
    if (skipped.has(index)) {
      const remaining = new Set(skipped);
      remaining.delete(index);
      setSkipped(remaining);
    }
    setCurrentExerciseIndex(index);
    setIsComplete(false);
  }

  function handleSwap(choice: SwapChoice) {
    if (!swapExercise(currentExerciseIndex, currentExercise.key, choice)) return false;
    setDraft(null);
    setUndo(null);
    return true;
  }

  function moveOn() {
    if (nextIndex === -1) {
      timer.dismiss();
      setIsComplete(true);
    } else {
      navigateTo(nextIndex);
    }
  }

  function skipExercise() {
    const before = skipped;
    setSkipped(new Set(skipped).add(currentExerciseIndex));
    setUndo({
      message: `Skipped ${currentExercise.name}`,
      run: () => {
        setSkipped(before);
        setCurrentExerciseIndex(currentExerciseIndex);
        setIsComplete(false);
      },
    });
    moveOn();
  }

  // Keep the guard on this screen so it also covers transitions between lifts.
  const lastTapAt = useRef(0);
  function handleCompleteSet(set: SetLog) {
    if (!cycleState || !currentExercise || finishedLift) return;
    const now = Date.now();
    if (now - lastTapAt.current < 500) return;
    if (!logSet(currentExerciseIndex, set, currentSetIndex, currentExercise.key)) return;
    lastTapAt.current = now;
    setDraft(null);

    const missed = set.failed || set.reps < currentExercise.reps;
    if (isPrAttempt && set.is_pr && missed) failPr(currentExercise.key);

    setUndo({
      message: `${currentExercise.name} · ${set.weight} ${units} × ${set.reps}${set.failed ? " · Failed" : ""}`,
      run: () => {
        if (undoLastSet()) {
          timer.dismiss();
          lastTapAt.current = 0;
          setCurrentExerciseIndex(currentExerciseIndex);
          setIsComplete(false);
        }
      },
    });

    const lastSet = currentSetIndex + 1 >= totalSets;
    if (!lastSet || nextIndex !== -1) {
      const seconds =
        currentExercise.type === "black"
          ? (profile?.rest_timer_accessory ?? 90)
          : (profile?.rest_timer_compound ?? 180);
      if (seconds > 0) timer.start(seconds);
      else timer.dismiss();
    }
    if (lastSet) moveOn();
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
          exercises={preview.exercises}
          targets={displayTargets}
          onResume={index => navigateTo(positions[index])}
          onFinish={handleFinish}
          onDiscard={confirmDiscard}
          isFirstWorkout={history.length === 0}
        />
        {undoBar}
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
        <Text style={styles.statusLabel}>● SESSION · LIVE</Text>
        <View style={styles.statusRight}>
          {elapsedTime ? <Text style={styles.elapsedTime}>{elapsedTime}</Text> : null}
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
              : `Set ${currentSetIndex + 1}/${totalSets} · ${isChinups ? "+" : ""}${load} ${units} × ${currentExercise.reps}${currentExercise.type === "black" ? "+" : ""}`
          }
          plates={!finishedLift && plates ? `${plates} ${units} per side` : null}
        />
      )}

      <SetLogger
        key={`${currentExercise.key}:${currentSetIndex}:${targetWeight}`}
        exercise={currentExercise}
        totalSets={totalSets}
        weight={targetWeight}
        currentWeight={load}
        setWeight={value => setDraft({ key: currentExercise.key, index: currentSetIndex, load: value })}
        isBarbell={isBarbell}
        isPrAttempt={isPrAttempt}
        previous={previous}
        warmupSets={warmupSets}
        units={units}
        isChinups={isChinups}
        onComplete={handleCompleteSet}
        onSwap={handleSwap}
        onSkip={skipExercise}
        onNext={moveOn}
        nextExercise={exercises[nextIndex]?.name}
      />
      {undoBar}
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
    minHeight: 44,
  },
  statusLabel: {
    color: colors.accent,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
  },
  elapsedTime: {
    color: colors.textSecondary,
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textAlign: "right",
  },
  statusRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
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
    minHeight: 44,
    justifyContent: "center",
  },
  undoButtonText: {
    color: colors.accent,
    fontFamily: fonts.display,
    fontSize: 16,
  },
});
