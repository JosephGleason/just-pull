import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { ExerciseType } from "../types";
import type { LiftTarget } from "../targets";
import { eachWeight } from "../setEntry";
import { GuideButton } from "./ExerciseGuide";
import { LiftProgressLink } from "./LiftInsights";
import { LiftRest } from "./LiftRest";
import { PinnedNote, SetupNote } from "./SetupNote";
import { colors, fonts } from "../theme";

interface ExerciseCardProps {
  liftKey: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
  type: ExerciseType;
  isResting: boolean;
  units: string;
  isChinups: boolean;
  paired?: boolean;
  index?: number;
  isActive?: boolean;
  isDone?: boolean;
  suggestion?: LiftTarget;
  status?: string;
}

export function ExerciseCard({
  liftKey,
  name,
  sets,
  reps,
  weight,
  type,
  isResting,
  units,
  isChinups,
  paired = false,
  index = 0,
  isActive = false,
  isDone = false,
  suggestion,
  status,
}: ExerciseCardProps) {
  const [expanded, setExpanded] = useState(false);
  const indexLabel = String(index + 1).padStart(2, "0");
  const isAmrap = type === "black";
  const scheme = isAmrap
    ? `${sets}×${reps}+AMRAP`
    : `${sets}×${reps}`;
  const weightLabel = suggestion?.weight === null ? "—" : isChinups ? `+${weight}` : String(paired ? eachWeight(weight) : weight);
  // `units` can be momentarily undefined during the post-login profile
  // hydration race; default it so a transient render doesn't crash the card.
  const unitLabel = (units ?? "lb").toUpperCase() + (paired ? " EACH" : "");

  if (isResting) {
    return (
      <View style={styles.row}>
        <View style={[styles.body, styles.rowResting]}>
          <Text numberOfLines={1} style={[styles.indexNum, styles.indexResting]}>{indexLabel}</Text>
          <View style={styles.center}>
            <Text style={styles.nameResting} numberOfLines={1}>{name}</Text>
            <Text style={styles.schemeResting}>REST THIS WEEK</Text>
          </View>
          <View style={styles.right}>
            <Text style={styles.restLabel}>REST</Text>
          </View>
        </View>
        <GuideButton liftKey={liftKey} name={name} />
      </View>
    );
  }

  return (
    <View>
      <View style={[styles.row, isActive && styles.rowActive]}>
        <Pressable onPress={() => setExpanded(!expanded)} style={styles.body}
          disabled={!suggestion} accessibilityRole="button" accessibilityState={{ expanded }}
          accessibilityHint="Shows target details, progress, setup note and rest timer">
          <Text numberOfLines={1} style={[styles.indexNum, isActive && styles.indexActive]}>{indexLabel}</Text>
          <View style={styles.center}>
            <Text style={[styles.name, isDone && styles.textDone]}>{name}</Text>
            <Text style={isDone ? styles.doneLabel : styles.scheme}>{isDone ? "✓ LOGGED" : scheme}</Text>
            {!!status && <Text style={styles.status}>{status}</Text>}
            {suggestion && !isDone && (
              <Text style={styles.cue}>{suggestion.cue} {expanded ? "−" : "›"}</Text>
            )}
          </View>
          <View style={styles.right}>
            <Text style={[styles.weight, isDone && styles.textDone]} adjustsFontSizeToFit numberOfLines={1}>
              {weightLabel}
            </Text>
            <Text style={[styles.unit, isDone && styles.textDone]}>{unitLabel}</Text>
          </View>
        </Pressable>
        <GuideButton liftKey={liftKey} name={name} />
      </View>
      <PinnedNote lift={{ key: liftKey, name }} />
      {expanded && suggestion && (
        <View style={styles.explanation}>
          <Text style={styles.reason}>{suggestion.reason}</Text>
          <LiftProgressLink liftKey={liftKey} name={name} reps={reps} />
          <View style={styles.actions}>
            <SetupNote inline lift={{ key: liftKey, name }} />
            <LiftRest lift={{ key: liftKey, name, type }} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cue: { color: colors.accentHot, fontFamily: fonts.medium, fontSize: 13, marginTop: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" },
  explanation: { paddingHorizontal: 18, paddingVertical: 12, backgroundColor: colors.surfaceElevated },
  reason: { color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 12, paddingRight: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: 10,
  },
  body: { flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 12, gap: 8 },
  status: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  rowActive: {
    backgroundColor: colors.accentGlow,
  },
  rowResting: {
    opacity: 0.35,
  },
  indexNum: {
    minWidth: 18,
    flexShrink: 0,
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 0.11 * 11, // 0.15em
    color: colors.textTertiary,
  },
  indexActive: {
    color: colors.accent,
  },
  indexResting: {
    color: colors.textTertiary,
  },
  center: {
    flex: 1,
  },
  name: {
    fontFamily: fonts.semiBold,
    fontSize: 17,
    letterSpacing: -0.005 * 17,
    color: colors.text,
  },
  nameResting: {
    fontFamily: fonts.semiBold,
    fontSize: 17,
    letterSpacing: -0.005 * 17,
    color: colors.textTertiary,
  },
  scheme: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 0.1 * 10, // 0.1em
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginTop: 2,
  },
  schemeResting: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 0.1 * 10,
    color: colors.textTertiary,
    textTransform: "uppercase",
    marginTop: 2,
  },
  right: {
    maxWidth: "34%",
    alignItems: "flex-end",
  },
  weight: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    color: colors.text,
  },
  unit: {
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 0.15 * 9,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginTop: -2,
  },
  restLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 0.15 * 10,
    color: colors.textTertiary,
    textTransform: "uppercase",
  },
  doneLabel: {
    fontFamily: fonts.mono,
    fontSize: 9,
    color: colors.green,
    textTransform: "uppercase",
    letterSpacing: 0.1 * 9,
    marginTop: 2,
  },
  textDone: {
    opacity: 0.7,
  },
});
