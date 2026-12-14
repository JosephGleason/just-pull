import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "../theme";
import { formatPlatesPerSide, type PlateInfo } from "../utils/plates";
import type { Units } from "../types";
import type { WarmupPlan } from "../warmups";
import { GuideButton } from "./ExerciseGuide";
import { GymSheet, ui } from "./GymSheet";

interface Props {
  plan: WarmupPlan;
  name: string;
  liftKey: string;
  units: Units;
  checked: number;
  onChange: (delta: 1 | -1) => boolean;
  onDismiss: () => void;
}

function Change({ label, plates, units }: { label: string; plates: PlateInfo[]; units: Units }) {
  if (!plates.length) return null;
  return (
    <View style={styles.change}>
      <Text style={[ui.caption, styles.verb, label === "ADD" && styles.orange]}>{label}</Text>
      <Text style={[styles.amount, label === "ADD" && styles.orange]}>
        {formatPlatesPerSide(plates)} {units}
      </Text>
    </View>
  );
}

export function WarmupSuggestion({ plan, name, liftKey, units, checked, onChange, onDismiss }: Props) {
  const [stale, setStale] = useState(false);
  const lastPress = useRef(0);
  const active = plan.steps[checked];
  const { remove, keep, add } = active.changes;
  const ready = checked === plan.total;
  function change(delta: 1 | -1) {
    const now = Date.now();
    if (delta > 0 && now - lastPress.current < 350) return;
    lastPress.current = delta > 0 ? now : 0;
    if (!onChange(delta)) setStale(true);
  }
  return (
    <GymSheet label="Warmup sets" title={name} onClose={onDismiss}
      footer={
        <View style={ui.row}>
          {checked > 0 && !stale && (
            <Pressable style={ui.secondary} accessibilityRole="button" accessibilityLabel="Undo last warm-up"
              onPress={() => change(-1)}>
              <Text style={ui.link}>UNDO</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" style={[ui.primary, styles.expand]}
            onPress={ready || stale ? onDismiss : () => change(1)}
            accessibilityLabel={ready || stale ? "Back to exercise" : `Complete warm-up ${checked + 1}`}>
            <Text style={ui.action}>{ready || stale ? "BACK TO EXERCISE" : `CHECK OFF ${checked + 1} / ${plan.total}`}</Text>
          </Pressable>
        </View>
      }>
      <View accessibilityLiveRegion="polite" style={styles.focus}>
        <View style={ui.row}>
          <Text style={[ui.caption, styles.orange, styles.expand]}>
            {ready ? "FIRST WORK SET" : `WARM-UP ${checked + 1} OF ${plan.total}`}
          </Text>
          <GuideButton liftKey={liftKey} name={name} context="warm-up" />
        </View>
        <Text style={styles.load} adjustsFontSizeToFit numberOfLines={1}>
          {active.weight} {units} × {active.reps}
        </Text>
        {!active.available ? (
          <Text style={ui.error}>Your rack can’t make this load. Return to the lift to choose a nearby weight.</Text>
        ) : checked === 0 ? (
          <Text style={ui.body}>Start with the empty {active.weight} {units} bar.</Text>
        ) : (
          <>
            <Text style={ui.caption}>ON EACH SIDE</Text>
            <Change label="REMOVE" plates={remove} units={units} />
            <Change label="KEEP" plates={keep} units={units} />
            <Change label="ADD" plates={add} units={units} />
          </>
        )}
      </View>
      {stale && <Text style={ui.error}>The session changed. Reopen Warm Up to see the current step.</Text>}
      <View>
        {plan.steps.map((step, i) => (
          <View key={i} style={[styles.row, i === checked && styles.active]}>
            <Text style={[ui.caption, styles.number, i < checked && styles.done]}>
              {i < checked ? "✓" : i === plan.total ? "W" : `0${i + 1}`}
            </Text>
            <Text style={[styles.expand, ui.detail, i === checked && styles.orange]}>
              {step.label}
            </Text>
            <Text style={[styles.numbers, i < checked && styles.done]}>{step.weight} {units} × {step.reps}</Text>
          </View>
        ))}
      </View>
      <Text style={ui.detail}>
        {ready ? "Warm-ups complete. Log the first work set on the exercise screen."
          : "Warm-ups stay separate from your work sets, volume and records. Close anytime to return to your lift."}
      </Text>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  focus: { padding: 14, backgroundColor: colors.surfaceElevated, gap: 4, borderLeftWidth: 3,
    borderLeftColor: colors.accent },
  load: { fontFamily: fonts.display, fontSize: 40, lineHeight: 53, color: colors.text, marginBottom: 5 },
  change: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 25 },
  verb: { width: 70 },
  amount: { fontFamily: fonts.monoBold, color: colors.text, fontSize: 15, flex: 1 },
  expand: { flex: 1 },
  row: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8,
    borderBottomColor: colors.hairline, borderBottomWidth: 1 },
  active: { backgroundColor: colors.accentGlow },
  number: { width: 24 },
  numbers: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 13 },
  done: { color: colors.green },
  orange: { color: colors.accentHot },
});
