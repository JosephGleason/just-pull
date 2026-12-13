import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { canUsePair, eachWeight, pairedLift, pairLabel, readLoadInput, readReps } from "../setEntry";
import { MAX_LOAD } from "../utils/plates";
import type { ExerciseLog, Units } from "../types";
import { colors, fonts } from "../theme";
import { GymSheet, ui } from "./GymSheet";

export type EntryField = "weight" | "reps";

export function useLoadInput(initial?: number, paired = false) {
  const [each, setEach] = useState(paired);
  const [text, setText] = useState(() =>
    initial == null ? "" : String(paired ? eachWeight(initial) : initial));
  const maximum = Math.max(MAX_LOAD, initial ?? 0);
  const total = readLoadInput(text, each, maximum);

  // Switching views should never double the load that's already on screen.
  function switchMode(next: boolean) {
    if (each === next) return;
    setText(total == null ? "" : String(next ? eachWeight(total) : total));
    setEach(next);
  }
  function begin(value?: number, pair = false) {
    setEach(pair);
    setText(value == null ? "" : String(pair ? eachWeight(value) : value));
  }
  return { text, setText, each, switchMode, total, maximum, begin };
}

type LoadInput = ReturnType<typeof useLoadInput>;

export function PairMode({ load, units }: { load: LoadInput; units: Units }) {
  return (
    <View style={styles.mode}>
      <View style={ui.row}>
        {[true, false].map(each => (
          <Pressable key={String(each)} accessibilityRole="button"
            accessibilityState={{ selected: each === load.each }}
            accessibilityLabel={each ? "Weight per hand" : "Combined weight"}
            onPress={() => load.switchMode(each)}
            style={[ui.secondary, styles.field, each === load.each && styles.active]}>
            <Text style={[ui.caption, each === load.each && ui.link]}>{each ? "PER HAND" : "TOTAL"}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={ui.detail} accessibilityLiveRegion="polite">
        {load.total != null ? pairLabel(load.total, units)
          : load.each ? "Enter one dumbbell. We’ll add the two together." : "Enter the combined weight of both dumbbells."}
      </Text>
    </View>
  );
}

export function EntryFields({ lift, units, load, reps, setReps, focus, focusRef, onDone }: {
  lift: ExerciseLog;
  units: Units;
  load: LoadInput;
  reps: string;
  setReps: (n: string) => void;
  focus?: EntryField;
  focusRef?: React.Ref<TextInput>;
  onDone: () => void;
}) {
  const kind = lift.key.startsWith("chinups") ? "ADDED" :
    load.each ? "EACH" : canUsePair(lift) ? "TOTAL" : "WEIGHT";
  return (
    <>
      {canUsePair(lift) && <PairMode load={load} units={units} />}
      <View style={ui.row}>
        <View style={styles.field}>
          <Text style={ui.caption}>{kind} · {units.toUpperCase()}</Text>
          <TextInput style={[ui.input, styles.value]} value={load.text} onChangeText={load.setText}
            accessibilityLabel={`Set weight${load.each ? " per hand" : ""} in ${units}`}
            ref={focus === "weight" ? focusRef : undefined} selectTextOnFocus
            autoFocus={Platform.OS !== "android" && focus === "weight"} keyboardType="decimal-pad"
            maxLength={10} returnKeyType="done" onSubmitEditing={onDone} />
        </View>
        <View style={styles.field}>
          <Text style={ui.caption}>REPS</Text>
          <TextInput style={[ui.input, styles.value]} value={reps} onChangeText={setReps}
            accessibilityLabel="Set reps" ref={focus === "reps" ? focusRef : undefined} selectTextOnFocus
            autoFocus={Platform.OS !== "android" && focus === "reps"}
            keyboardType="number-pad" maxLength={5} returnKeyType="done" onSubmitEditing={onDone} />
        </View>
      </View>
    </>
  );
}

export function entryError(load: LoadInput, reps: number | null) {
  if (load.total == null) return `Enter 0 to ${load.maximum / (load.each ? 2 : 1)} with up to two decimal places.`;
  if (reps == null) return "Enter reps as a whole number from 0 to 9999.";
  return null;
}

interface EntryProps {
  lift: ExerciseLog;
  weight: number;
  reps: number;
  units: Units;
  focus: EntryField;
  onApply: (value: number, reps: number) => void;
  onClose: () => void;
}

// Keep typing local to this sheet. Only Apply changes the next set, and it
// writes the two numbers together. Logging remains a separate action.
export function SetEntry({ lift, weight, reps, units, focus, onApply, onClose }: EntryProps) {
  const load = useLoadInput(weight, pairedLift(lift));
  // Android may select the number before the modal owns a window, leaving
  // the keypad closed. Wait for that window before asking it to focus.
  const field = React.useRef<TextInput>(null);
  const pending = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(pending.current), []);
  function focusInput() {
    // onShow still runs before Android finishes moving the keyboard from
    // the workout window to the dialog. Let its fade finish first.
    pending.current = setTimeout(() => {
      if (!TextInput.State.currentlyFocusedInput()) field.current?.focus();
    }, 250);
  }
  const [repText, setReps] = useState(String(reps));
  const count = readReps(repText);
  const error = entryError(load, count);
  function apply() {
    if (load.total == null || count == null) return;
    onApply(load.total, count);
    onClose();
  }
  return (
    <GymSheet title={lift.name} label={`Next set · ${lift.sets.length + 1}`} onClose={onClose}
      onShow={Platform.OS === "android" ? focusInput : undefined}
      footer={
        <Pressable accessibilityRole="button" accessibilityLabel="Apply weight and reps"
          disabled={!!error} accessibilityState={{ disabled: !!error }} onPress={apply}
          style={[ui.primary, !!error && ui.disabled]}>
          <Text style={ui.action}>APPLY TO SET</Text>
        </Pressable>
      }>
      <EntryFields lift={lift} units={units} load={load} reps={repText} setReps={setReps}
        focus={focus} focusRef={field} onDone={apply} />
      <Text style={error ? ui.error : ui.detail} accessibilityLiveRegion="polite">
        {error ?? (count === 0 ? "Use Fail to record a zero-rep attempt." :
          lift.key.startsWith("chinups") ? "Enter only the extra weight. Use 0 for body weight." :
          "You’ll still tap Log Set when you’re done.")}
      </Text>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, gap: 6 },
  mode: { gap: 7 },
  active: { backgroundColor: colors.accentGlow, borderColor: colors.accent },
  value: { fontSize: 22, minHeight: 56, fontFamily: fonts.monoBold },
});
