import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { GuideButton } from "./ExerciseGuide";
import { SetEntry, type EntryField } from "./SetEntry";
import { eachWeight, pairedLift, setLabel } from "../setEntry";
import { MAX_LOAD } from "../utils/plates";
import type { SessionExercise, SetLog, Units } from "../types";
import type { PreviousLift } from "../workoutProgress";
import type { WarmupPlan } from "../warmups";
import { WarmupSuggestion } from "./WarmupSuggestion";
import { usePlates } from "../hooks/useGym";
import { GymSheet, ui } from "./GymSheet";
import { NearbyLoads, PlateCalculator, PlateWarning } from "./PlateCalculator";
import { earlierCount, scheduledName, type SwapChoice } from "../swaps";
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
  warmup: WarmupPlan | null;
  checked: number;
  onWarmup: (delta: 1 | -1) => boolean;
  onComplete: (set: SetLog) => void;
  onSkip: () => void;
  onEdit: () => void;
  onNext: () => void;
  pairedNext?: string;
  nextExercise?: string;
}

function Stepper({
  value,
  kind,
  onChange,
  onType,
  limit,
  compact,
  inline,
}: {
  value: number;
  kind: "weight" | "reps";
  onChange: (value: number) => void;
  onType: () => void;
  limit: number;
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
  const pencil = (
    <Svg width={13} height={13} viewBox="0 0 16 16">
      <Path d="M2 14l1-4 8-8q1-1 2 0l1 1q1 1 0 2l-8 8z M10 3l3 3"
        strokeWidth={1.45} stroke={colors.accentHot} fill="none" strokeLinejoin="round" />
    </Svg>
  );
  const button = (delta: number) => {
    const amount = Math.abs(delta);
    const action = delta < 0 ? "Subtract" : "Add";
    const noun = weight ? (delta < 0 ? "from weight" : "to weight") : amount === 1 ? "rep" : "reps";
    return (
      <TouchableOpacity
        style={[styles.stepButton, !!inline && styles.inlineButton]}
        onPress={() => onChange(Math.min(limit, Math.max(0, Number((value + delta).toFixed(3)))))}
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
      <TouchableOpacity style={styles.center} onPress={onType} accessibilityRole="button"
        accessibilityLabel={weight ? "Type weight" : "Type reps"}
        accessibilityValue={{ text: String(value) }} accessibilityHint="Opens weight and rep entry">
        {!!inline && (
          <View style={styles.inlineHeading} pointerEvents="none">
            <Text style={styles.inlineMeta} numberOfLines={1} adjustsFontSizeToFit>{inline}</Text>
            {pencil}
          </View>
        )}
        <Text
          style={[styles.value, { fontSize, lineHeight: Math.ceil(fontSize * 1.22) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
        {!inline && <View style={styles.pencil} pointerEvents="none">{pencil}</View>}
      </TouchableOpacity>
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
  warmup,
  checked,
  onWarmup,
  onComplete,
  onSkip,
  onSwap,
  onNext,
  onEdit,
  pairedNext,
  nextExercise,
}: SetLoggerProps) {
  const { calculate, ready: rackReady } = usePlates(units);
  const plan = isBarbell && rackReady ? calculate(currentWeight) : null;
  const [typing, setTyping] = useState<EntryField | null>(null);
  const [confirmation, setConfirmation] = useState<SetLog | null>(null);
  const [showPlates, setShowPlates] = useState(false);
  const [showWarmup, setShowWarmup] = useState(false);
  const [space, setSpace] = useState(500);
  const extra = (pairedNext ? 28 : 0) + (exercise.name.length > 8 ? 24 : 0) + (plan && !plan.available ? 50 : 0) + (exercise.replaces ? 40 : 0);
  const compact = space - extra < 465;
  const tight = space - extra < 385;
  const { sets, name, type, reps: targetReps } = exercise;
  const isAmrap = type === "black";
  const longName = name.length > 8;
  const done = sets.length >= totalSets;
  const kept = earlierCount(exercise);
  const last = sets[sets.length - 1];
  const canRepeat = last && !last.failed && last.reps > 0;
  const weightDelta = Number((currentWeight - weight).toFixed(2));
  const paired = pairedLift(exercise);
  const shown = paired ? eachWeight(currentWeight) : currentWeight;
  const loadLabel = isChinups ? "ADDED" : paired ? "EACH" : "WEIGHT";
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
          <GuideButton inline liftKey={exercise.key} name={exercise.name} />
          <SetupNote lift={exercise} inline />
          <Text style={[styles.meta, styles.success]}>
            {sets.length + kept} OF {totalSets + kept} SETS LOGGED
          </Text>
          {editButton}
          {exercise.earlier?.map(row => (
            <View key={row.key} style={styles.earlier}>
              <Text style={styles.meta}>{row.name.toUpperCase()}</Text>
              <Text style={styles.resultValue}>
                {row.sets.map(set => `${set.failed ? "✗ " : ""}${setLabel(row, set.weight, units, set.reps)}`).join(" · ")}
              </Text>
            </View>
          ))}
          {kept > 0 && <Text style={styles.meta}>{name.toUpperCase()}</Text>}
          {sets.map((set, i) => (
            <View key={i} style={styles.result}>
              <Text style={styles.meta}>SET {i + 1}</Text>
              <Text style={[styles.resultValue, set.failed && styles.failure]}>
                {setLabel(exercise, set.weight, units, set.reps)}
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
        {longName && (
          <Text style={[styles.name, styles.longName]} numberOfLines={1} adjustsFontSizeToFit>
            {name.toUpperCase()}
          </Text>
        )}
        <View style={[styles.header, (compact || longName) && styles.smallHeader]}>
          <View style={styles.title}>
            {!longName && (
              <Text style={[styles.name, compact && styles.smallName]} numberOfLines={1} adjustsFontSizeToFit>
                {name.toUpperCase()}
              </Text>
            )}
            <Text style={styles.meta}>
              SET {sets.length + 1} OF {totalSets}
              {tight || isPrAttempt ? "" : ` · ${totalSets} × ${targetReps}`}
              {isAmrap ? " · AMRAP" : ""}
              {isPrAttempt && currentWeight >= weight && (
                <Text style={styles.pr}>{tight ? " · PR" : "\nPR ATTEMPT"}</Text>
              )}
            </Text>
          </View>
          <GuideButton liftKey={exercise.key} name={exercise.name} />
          <SetupNote lift={exercise} />
          <SwapExercise exercise={exercise} totalSets={totalSets} units={units} onSwap={onSwap} />
        </View>
        {!!pairedNext && <Text style={styles.swapInfo}>SUPERSET · {pairedNext}</Text>}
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
          {warmup && (
            <TouchableOpacity
              style={styles.warmup}
              onPress={() => setShowWarmup(true)}
              accessibilityRole="button"
              accessibilityLabel="Show warmup sets"
            >
              <Text style={[styles.link, checked === warmup.total && styles.success]}>
                {checked === warmup.total ? "WARM ✓" : checked ? `WARM ${checked}/${warmup.total} ›` : "WARM UP ›"}
              </Text>
            </TouchableOpacity>
          )}
          {tight && plateButton}
        </View>

        <View style={styles.section}>
          {!tight && (
            <View style={styles.labels}>
              <Text style={styles.meta}>
                {isChinups ? "ADDED WEIGHT" : paired ? "PER HAND" : "WEIGHT"} · {units.toUpperCase()}
              </Text>
              {paired && <Text style={styles.meta}>{currentWeight} TOTAL</Text>}
              {!paired && weightDelta !== 0 && (
                <Text style={styles.delta}>
                  {weightDelta > 0 ? "+" : ""}
                  {weightDelta} {exercise.replaces ? "VS START" : "VS PLAN"}
                </Text>
              )}
              {plateButton}
            </View>
          )}
          <Stepper
            value={shown}
            kind="weight"
            onType={() => setTyping("weight")}
            limit={Math.max(MAX_LOAD, currentWeight) / (paired ? 2 : 1)}
            onChange={value => setWeight(paired ? Number((value * 2).toFixed(2)) : value)}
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
            limit={Math.max(9999, reps)}
            onType={() => setTyping("reps")}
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
          accessibilityHint={`${name}, ${currentWeight} ${units}${paired ? " total" : ""} for ${reps} repetitions`}
          accessibilityRole="button"
        >
          <Text style={styles.primaryLabel} numberOfLines={1} adjustsFontSizeToFit>LOG SET</Text>
          <Text style={styles.primaryValue} numberOfLines={1} adjustsFontSizeToFit>
            {paired ? `${currentWeight} ${units} total × ${reps}` : setLabel(exercise, currentWeight, units, reps)}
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
                REPEAT · {setLabel(exercise, last.weight, units, last.reps)}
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
      {typing && (
        <SetEntry lift={exercise} weight={currentWeight} reps={reps} units={units} focus={typing}
          onApply={setWeight} onClose={() => setTyping(null)} />
      )}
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
      {showWarmup && warmup && (
        <WarmupSuggestion key={warmup.id} name={name} liftKey={exercise.key} plan={warmup} checked={checked} units={units}
          onChange={onWarmup} onDismiss={() => setShowWarmup(false)} />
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
  longName: { fontSize: 23, lineHeight: 30, marginTop: 4 },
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
    flexWrap: "wrap", rowGap: 0,
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    columnGap: 10,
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
  inlineHeading: { flexDirection: "row", gap: 3, alignItems: "center" },
  inlineMeta: { flexShrink: 1, fontFamily: fonts.mono, color: "#B9B4AA", fontSize: 10, lineHeight: 13 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 48, paddingHorizontal: 6 },
  pencil: { position: "absolute", top: 2, right: 3 },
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
  primaryValue: { flexShrink: 1, maxWidth: "65%", fontFamily: fonts.monoBold, fontSize: 15, color: colors.textInverse },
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
