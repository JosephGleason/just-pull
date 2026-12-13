import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMeasures } from "../hooks/useMeasures";
import { GymSheet, ui } from "./GymSheet";
import { pairedLift, readReps } from "../setEntry";
import { EntryFields, entryError, useLoadInput } from "./SetEntry";
import type { SetChange } from "../setCorrections";
import type { ExerciseLog } from "../types";
import { colors, fonts } from "../theme";

interface Selection { lift: ExerciseLog; index: number }

interface Props {
  lifts: ExerciseLog[];
  initial?: Selection;
  saved?: boolean;
  goal?: number;
  onSave: (change: SetChange) => boolean;
  onClose: () => void;
}

export function SetEditor({ lifts, initial, saved, goal, onSave, onClose }: Props) {
  // Freeze the conversion while typing, even if another device just synced.
  const format = useMeasures();
  const { units, display, store } = useRef(format).current;
  const [selected, setSelected] = useState(initial);
  const load = useLoadInput(initial ? display(initial.lift.sets[initial.index].weight) : undefined,
    initial && pairedLift(initial.lift));
  const [repText, setReps] = useState(() => initial ? String(initial.lift.sets[initial.index].reps) : "");
  const [failed, setFailed] = useState(!!initial?.lift.sets[initial.index].failed);
  const [stale, setStale] = useState(false);
  const submitting = useRef(false);

  if (!selected) return (
    <GymSheet label="This workout" title="Edit sets" onClose={onClose}>
      {lifts.filter(lift => lift.sets.length).map(lift => (
        <View key={lift.key}>
          <Text style={ui.caption}>{lift.name.toUpperCase()} · {units.toUpperCase()}{pairedLift(lift) ? " TOTAL" : ""}</Text>
          {lift.sets.map((set, index) => (
            <Pressable key={index} style={styles.entry} accessibilityRole="button"
              accessibilityLabel={`Edit ${lift.name} set ${index + 1}`}
              onPress={() => {
                load.begin(display(set.weight), pairedLift(lift));
                setReps(String(set.reps));
                setFailed(!!set.failed);
                setSelected({ lift, index });
              }}>
              <Text style={ui.caption}>SET {index + 1}</Text>
              <Text style={[styles.number, set.failed && styles.miss]}>
                {set.failed ? "✗ " : ""}{display(set.weight)} × {set.reps}
              </Text>
              <Text style={ui.link}>EDIT ›</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </GymSheet>
  );

  const { lift, index } = selected;
  const original = lift.sets[index];
  const weight = load.total;
  const reps = readReps(repText) ?? -1;
  const valid = weight != null && reps >= 0 && (failed || reps > 0);
  const changed = weight !== display(original.weight) || reps !== original.reps || failed !== !!original.failed;
  const enabled = changed && valid && !stale;
  const confirm = () => {
    if (!enabled || submitting.current || weight == null) return;
    submitting.current = true;
    const next = store(weight, original.weight, lift.replaces ? undefined : goal, lift.program_goal);
    if (onSave({ key: lift.key, index, original, weight: next, reps, failed })) onClose();
    else setStale(true);
  };
  return (
    <GymSheet label={`Edit set ${index + 1}`} title={lift.name} onClose={onClose}
      footer={
        <Pressable accessibilityRole="button" disabled={!enabled} accessibilityState={{ disabled: !enabled }}
          onPress={confirm} style={[ui.primary, !enabled && ui.disabled]}>
          <Text style={ui.action}>SAVE CHANGES</Text>
        </Pressable>
      }>
      <Text style={ui.detail}>
        Logged {display(original.weight)} {units}{pairedLift(lift) ? " total" : ""} × {original.reps}{original.failed ? " · Failed" : ""}
        {saved ? ". Updates History and Progress. Your current plan stays the same." : ". Later sets and your rest timer stay in place."}
      </Text>
      <EntryFields lift={lift} units={units} load={load} reps={repText} setReps={setReps} onDone={confirm} />
      <View style={ui.row}>
        {[false, true].map(miss => (
          <Pressable key={String(miss)} accessibilityRole="button" accessibilityState={{ selected: failed === miss }}
            onPress={() => setFailed(miss)}
            style={[ui.secondary, styles.toggle, failed === miss && styles.active]}>
            <Text style={[ui.caption, failed === miss && ui.link]}>{miss ? "FAILED" : "COMPLETED"}</Text>
          </Pressable>
        ))}
      </View>
      {stale ? <Text style={ui.error}>This set has changed. Close and reopen it to see the latest entry.</Text>
        : !valid ? <Text style={ui.error}>
          {weight == null ? entryError(load, reps)
            : reps === 0 ? "For zero reps, mark the set as failed." : "Enter the number of reps as a whole number."}
        </Text>
        : !saved && !failed && reps < lift.reps ? <Text style={ui.detail}>Below the {lift.reps}-rep target. This set won’t earn a program record.</Text>
        : null}
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: "row", alignItems: "center", gap: 16, minHeight: 56,
    borderBottomWidth: 1, borderColor: colors.hairline },
  number: { flex: 1, fontFamily: fonts.monoBold, fontSize: 17, color: colors.text },
  miss: { color: colors.pr },
  toggle: { flex: 1 },
  active: { backgroundColor: colors.accentGlow, borderColor: colors.accent },
});
