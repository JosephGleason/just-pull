import React, { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { SessionExercise, SetLog, Units } from "../types";
import type { PreviousLift } from "../workoutProgress";
import type { WarmupSet } from "../hooks/useWarmup";
import { WarmupSuggestion } from "./WarmupSuggestion";
import { usePlates } from "../hooks/useGym";
import { GymSheet, ui } from "./GymSheet";
import { NearbyLoads, PlateCalculator, PlateWarning } from "./PlateCalculator";
import { earlierCount, scheduledName, variation, type SwapChoice } from "../swaps";
import { SwapExercise } from "./SwapExercise";
import { SetupNote, PinnedNote } from "./SetupNote";
import { LiftHistory } from "./LiftHistory";
import { colors, fonts } from "../theme";

interface SetLoggerProps {
  exercise: SessionExercise;
  onSwap: (choice: SwapChoice) => boolean;
  totalSets: number;
  weight: number;
  isPrAttempt: boolean;
  previous: PreviousLift[];
  units: Units;
  reps: number;
  setReps: (reps: number) => void;
  currentWeight: number;
  setWeight: (value: number, reps?: number) => void;
  isBarbell: boolean;
  isChinups: boolean;
  warmupSets: WarmupSet[];
  onComplete: (set: SetLog) => void;
  onSkip: () => void;
  onEdit: () => void;
  onNext: () => void;
  nextExercise?: string;
}

function Stepper({
  value,
  kind,
  onChange,
  compact,
  inline,
}: {
  value: number;
  kind: "weight" | "reps";
  onChange: (value: number) => void;
  compact: boolean;
  inline?: string;
}) {
  const [width, setWidth] = useState(328);
  const weight = kind === "weight";
  const step = weight ? 2.5 : 1;
  const maxSize = inline ? 36 : compact ? 74 : weight ? 100 : 84;
  const available = width - (inline ? 204 : 156);
  const fontSize = Math.max(
    16,
    Math.min(maxSize, Math.floor(available / (0.56 * String(value).length)))
  );
  const button = (delta: number) => {
    const amount = Math.abs(delta);
    const action = delta < 0 ? "Subtract" : "Add";
    const noun = weight ? (delta < 0 ? "from weight" : "to weight") : amount === 1 ? "rep" : "reps";
    return (
      <TouchableOpacity
        style={[styles.stepButton, !!inline && styles.inlineButton]}
        onPress={() => onChange(Math.max(0, Number((value + delta).toFixed(2))))}
        accessibilityRole="button"
        accessibilityLabel={`${action} ${amount} ${noun}`}
      >
        <Text style={[styles.stepLabel, !!inline && styles.inlineLabel]}>
          {delta < 0 ? "−" : "+"}
          {amount}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.stepper} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={inline ? styles.inlineSide : styles.side}>
        {button(inline ? -2 * step : -step)}
        {button(inline ? -step : -2 * step)}
      </View>
      <View style={styles.center}>
        {!!inline && <Text style={styles.inlineMeta}>{inline}</Text>}
        <Text
          style={[styles.value, { fontSize, lineHeight: Math.ceil(fontSize * 1.22) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
      </View>
      <View style={inline ? styles.inlineSide : styles.side}>
        {button(step)}
        {button(2 * step)}
      </View>
    </View>
  );
}

export function SetLogger({
  exercise,
  totalSets,
  weight,
  currentWeight,
  setWeight,
  reps,
  setReps,
  isBarbell,
  isPrAttempt,
  previous,
  units,
  isChinups,
  warmupSets,
  onComplete,
  onSkip,
  onSwap,
  onNext,
  onEdit,
  nextExercise,
}: SetLoggerProps) {
  const { calculate, ready: rackReady } = usePlates(units);
  const plan = isBarbell && rackReady ? calculate(currentWeight) : null;
  const [confirmation, setConfirmation] = useState<SetLog | null>(null);
  const [showPlates, setShowPlates] = useState(false);
  const [showWarmup, setShowWarmup] = useState(false);
  const [space, setSpace] = useState(500);
  const extra = (plan && !plan.available ? 50 : 0) + (exercise.replaces ? 40 : 0);
  const compact = space - extra < 465;
  const tight = space - extra < 385;
  const { sets, name, type, reps: targetReps } = exercise;
  const isAmrap = type === "black";
  const done = sets.length >= totalSets;
  const kept = earlierCount(exercise);
  const last = sets[sets.length - 1];
  const canRepeat = last && !last.failed && last.reps > 0;
  const weightDelta = Number((currentWeight - weight).toFixed(2));
  const paired = variation(exercise)?.equipment === "Dumbbells";
  const loadLabel = isChinups ? "ADDED" : paired ? "BOTH" : "WEIGHT";
  const editButton = (sets.length > 0 || kept > 0) && (
    <TouchableOpacity onPress={onEdit} style={styles.warmup}
      accessibilityRole="button" accessibilityLabel="Edit logged sets">
      <Text style={styles.link}>EDIT SETS ›</Text>
    </TouchableOpacity>
  );
  const plateButton = !isChinups && !exercise.replaces && (
    <TouchableOpacity
      onPress={() => setShowPlates(true)}
      style={styles.plates}
      accessibilityRole="button"
      accessibilityLabel="Show plate calculator"
    >
      <Text style={styles.link}>PLATES ›</Text>
    </TouchableOpacity>
  );

  function submit(failed: boolean, actualWeight = currentWeight, actualReps = reps) {
    if (done || (!failed && actualReps <= 0)) return;
    const set = {
      weight: actualWeight,
      reps: actualReps,
      is_amrap: isAmrap,
      is_pr: isPrAttempt && actualWeight >= weight,
      failed,
    };
    if (isBarbell && rackReady && !calculate(actualWeight).available) setConfirmation(set);
    else onComplete(set);
  }

  if (done) {
    return (
      <View style={styles.container}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.completed}>
          <Text style={styles.name}>{name.toUpperCase()}</Text>
          <PinnedNote lift={exercise} />
          <SetupNote lift={exercise} inline />
          <Text style={[styles.meta, styles.success]}>
            {sets.length + kept} OF {totalSets + kept} SETS LOGGED
          </Text>
          {editButton}
          {exercise.earlier?.map(row => (
            <View key={row.key} style={styles.earlier}>
              <Text style={styles.meta}>{row.name.toUpperCase()}</Text>
              <Text style={styles.resultValue}>
                {row.sets.map(set => `${set.failed ? "✗ " : ""}${set.weight} ${units} × ${set.reps}`).join(" · ")}
              </Text>
            </View>
          ))}
          {kept > 0 && <Text style={styles.meta}>{name.toUpperCase()}</Text>}
          {sets.map((set, i) => (
            <View key={i} style={styles.result}>
              <Text style={styles.meta}>SET {i + 1}</Text>
              <Text style={[styles.resultValue, set.failed && styles.failure]}>
                {isChinups ? "+" : ""}
                {set.weight} {units} × {set.reps}
                {set.failed ? " · FAILED" : ""}
              </Text>
            </View>
          ))}
        </ScrollView>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.primary} onPress={onNext} accessibilityRole="button">
            <Text style={styles.primaryLabel}>
              {nextExercise ? `NEXT · ${nextExercise.toUpperCase()}` : "REVIEW WORKOUT"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        onLayout={(event) => setSpace(event.nativeEvent.layout.height)}
        bounces={false}
      >
        <View style={[styles.header, compact && styles.smallHeader]}>
          <View style={styles.title}>
            <Text
              style={[styles.name, compact && styles.smallName, name.length > 10 && styles.longName]}
              numberOfLines={name.length > 10 ? 2 : 1}
              adjustsFontSizeToFit
            >
              {name.toUpperCase()}
            </Text>
            <Text style={styles.meta}>
              SET {sets.length + 1} OF {totalSets}
              {tight || isPrAttempt ? "" : ` · ${totalSets} × ${targetReps}`}
              {isAmrap ? " · AMRAP" : ""}
              {isPrAttempt && currentWeight >= weight && (
                <Text style={styles.pr}>{tight ? " · PR" : " · PR ATTEMPT"}</Text>
              )}
            </Text>
          </View>
          <SetupNote lift={exercise} />
          <SwapExercise exercise={exercise} totalSets={totalSets} units={units} onSwap={onSwap} />
        </View>
        {(exercise.replaces || exercise.earlier?.length) ? (
          <Text style={styles.swapInfo}>
            {exercise.replaces ? `SWAP FOR ${scheduledName(exercise).toUpperCase()}` : "BACK ON PLAN"}
            {kept > 0 ? ` · ${kept} earlier ${kept === 1 ? "set" : "sets"} kept` : ""}
          </Text>
        ) : null}
        <PinnedNote lift={exercise} />
        <View style={styles.links}>
          <LiftHistory exercise={exercise} previous={previous} units={units} short={tight} />
          {editButton}
          {warmupSets.length > 0 && (
            <TouchableOpacity
              style={styles.warmup}
              onPress={() => setShowWarmup(true)}
              accessibilityRole="button"
              accessibilityLabel="Show warmup sets"
            >
              <Text style={styles.link}>WARM UP ›</Text>
            </TouchableOpacity>
          )}
          {tight && plateButton}
        </View>

        <View style={styles.section}>
          {!tight && (
            <View style={styles.labels}>
              <Text style={styles.meta}>
                {isChinups ? "ADDED WEIGHT" : paired ? "BOTH DUMBBELLS" : "WEIGHT"} · {units.toUpperCase()}
              </Text>
              {weightDelta !== 0 && (
                <Text style={styles.delta}>
                  {weightDelta > 0 ? "+" : ""}
                  {weightDelta} {exercise.replaces ? "VS START" : "VS PLAN"}
                </Text>
              )}
              {plateButton}
            </View>
          )}
          <Stepper
            value={currentWeight}
            kind="weight"
            onChange={setWeight}
            compact={compact}
            inline={
              tight ? `${loadLabel} · ${units.toUpperCase()}` : undefined
            }
          />
          {plan && !plan.available && (
            <PlateWarning weight={currentWeight} plan={plan} units={units} onSelect={setWeight} />
          )}
        </View>
        <View style={styles.section}>
          {!tight && (
            <View style={styles.repsLabel}>
              <Text style={styles.meta}>
                REPS · TARGET {targetReps}
                {isAmrap ? "+" : ""}
              </Text>
              {reps > targetReps && isAmrap && (
                <Text style={styles.delta}>+{reps - targetReps} OVER TARGET</Text>
              )}
              {isAmrap && (
                <TouchableOpacity
                  style={styles.plates}
                  onPress={() => setReps(reps + 3)}
                  accessibilityLabel="Add 3 reps"
                  accessibilityRole="button"
                >
                  <Text style={styles.link}>+3 REPS</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          <Stepper
            value={reps}
            kind="reps"
            onChange={setReps}
            compact={compact}
            inline={tight ? `REPS · ${targetReps}${isAmrap ? "+" : ""}` : undefined}
          />
        </View>
      </ScrollView>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.primary, reps === 0 && styles.disabled]}
          disabled={reps === 0}
          onPress={() => submit(false)}
          accessibilityLabel="Log set"
          accessibilityHint={`${name}, ${currentWeight} ${units} for ${reps} repetitions`}
          accessibilityRole="button"
        >
          <Text style={styles.primaryLabel}>LOG SET</Text>
          <Text style={styles.primaryValue}>
            {isChinups ? "+" : ""}
            {currentWeight} {units} × {reps}
          </Text>
        </TouchableOpacity>
        <View style={styles.secondaryRow}>
          <TouchableOpacity
            style={styles.fail}
            onPress={() => submit(true)}
            accessibilityRole="button"
            accessibilityLabel="Log failed set"
          >
            <Text style={styles.failLabel}>FAIL</Text>
          </TouchableOpacity>
          {canRepeat && (
            <TouchableOpacity
              style={styles.repeat}
              onPress={() => submit(false, last.weight, last.reps)}
              accessibilityRole="button"
              accessibilityLabel={`Repeat last set: ${last.weight} ${units} times ${last.reps} reps`}
            >
              <Text style={[styles.actionText, styles.repeatText]} numberOfLines={2} adjustsFontSizeToFit>
                REPEAT · {isChinups ? "+" : ""}
                {last.weight} {units} × {last.reps}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onSkip}
            style={styles.skip}
            accessibilityLabel={`Skip ${name}`}
            accessibilityRole="button"
          >
            <Text style={styles.actionText}>SKIP LIFT</Text>
          </TouchableOpacity>
        </View>
      </View>
      {showPlates && (
        <PlateCalculator
          onSelect={value => { setWeight(value); setShowPlates(false); }}
          weight={currentWeight}
          units={units}
          onClose={() => setShowPlates(false)}
        />
      )}
      {confirmation && (
        <GymSheet label="CHECK WEIGHT" title={`${confirmation.weight} ${units} unavailable`}
          onClose={() => setConfirmation(null)}>
          <Text style={ui.body}>Your saved bar and plates can’t make this weight. Pick another load, or confirm what you actually lifted.</Text>
          <NearbyLoads plan={calculate(confirmation.weight)} units={units} onSelect={value => {
            setWeight(value, confirmation.reps);
            setConfirmation(null);
          }} />
          <TouchableOpacity style={ui.secondary} accessibilityRole="button" onPress={() => {
            setConfirmation(null);
            onComplete(confirmation);
          }}>
            <Text style={ui.link}>LOG {confirmation.failed ? "FAILED " : ""}{confirmation.weight} {units.toUpperCase()} × {confirmation.reps} ANYWAY</Text>
          </TouchableOpacity>
        </GymSheet>
      )}
      {showWarmup && (
        <Modal animationType="fade" transparent onRequestClose={() => setShowWarmup(false)}>
          <View style={styles.overlay}>
            <ScrollView contentContainerStyle={styles.modalContent}>
              <WarmupSuggestion
                warmupSets={warmupSets}
                units={units}
                onDismiss={() => setShowWarmup(false)}
              />
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 6, flexGrow: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  smallHeader: { paddingTop: 2, paddingBottom: 2 },
  smallName: { fontSize: 27, lineHeight: 35 },
  longName: { fontSize: 23, lineHeight: 29 },
  title: { flex: 1, paddingRight: 8 },
  name: { fontFamily: fonts.display, fontSize: 34, lineHeight: 43, color: colors.text },
  meta: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 1,
    color: "#B9B4AA",
    lineHeight: 17,
  },
  pr: { color: colors.pr },
  swapInfo: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.pr, lineHeight: 16, paddingVertical: 6 },
  skip: {
    minHeight: 44,
    minWidth: 82,
    justifyContent: "center",
    alignItems: "center",
    borderColor: colors.hairlineStrong,
    borderWidth: 1,
  },
  actionText: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.4 },
  link: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.8 },
  links: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: 10,
  },
  warmup: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  section: { flexGrow: 1, justifyContent: "center" },
  labels: { flexDirection: "row", minHeight: 44, alignItems: "center", gap: 6 },
  plates: {
    minHeight: 44,
    marginLeft: "auto",
    justifyContent: "center",
    alignItems: "flex-end",
    minWidth: 62,
  },
  delta: { fontFamily: fonts.mono, color: colors.pr, fontSize: 11, flexShrink: 1 },
  repsLabel: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 28, marginTop: 3 },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  side: { gap: 5, width: 70 },
  inlineSide: { flexDirection: "row", gap: 4 },
  inlineButton: { minWidth: 46 },
  inlineLabel: { fontSize: 13 },
  inlineMeta: { fontFamily: fonts.mono, color: "#B9B4AA", fontSize: 10, lineHeight: 13 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  stepButton: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.hairline,
    borderWidth: 1,
  },
  stepLabel: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 16 },
  value: { color: colors.text, fontFamily: fonts.display, textAlign: "center", width: "100%" },
  actions: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: 8,
  },
  primary: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    gap: 8,
  },
  primaryLabel: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.textInverse,
    flexShrink: 1,
  },
  primaryValue: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.textInverse },
  disabled: { opacity: 0.4 },
  secondaryRow: { flexDirection: "row", gap: 8 },
  fail: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.red,
  },
  failLabel: { fontFamily: fonts.display, fontSize: 19, color: "#FF7165" },
  repeatText: { textAlign: "center", fontSize: 11 },
  repeat: {
    flex: 2,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 6,
    borderColor: colors.hairlineStrong,
    borderWidth: 1,
  },
  overlay: { flex: 1, backgroundColor: colors.overlay },
  modalContent: { flexGrow: 1, justifyContent: "center", paddingVertical: 32 },
  completed: { padding: 18, gap: 12 },
  success: { color: colors.green },
  failure: { color: "#FF7165" },
  earlier: { gap: 6, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.hairlineStrong },
  result: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.hairlineStrong,
    paddingVertical: 14,
  },
  resultValue: { fontSize: 18, fontFamily: fonts.bold, color: colors.text },
});
