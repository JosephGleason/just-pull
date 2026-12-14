import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { observable } from "@legendapp/state";
import { useSelector } from "@legendapp/state/react";
import type { LiftWin } from "../records";
import { colors, fonts } from "../theme";
import { useMeasures } from "../hooks/useMeasures";
import { WorkoutReportButton } from "./WorkoutComparison";
import { useWorkoutHistory } from "../hooks/useWorkoutHistory";
import { workoutStats } from "../workoutStats";
import type { Units } from "../types";

// A transient receipt for a local save. Opening History, re-rendering the
// Today screen or receiving a cloud update must never replay the haptic.
const receipt$ = observable<{ id: string; wins: LiftWin[] } | null>(null);

export function dismissCelebration() {
  receipt$.set(null);
}

export function celebrateSave(saved?: { id: string; wins: LiftWin[] }) {
  if (!saved) return dismissCelebration();
  receipt$.set(saved);
  if (saved.wins.length) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function RecordCelebration({ latestId, units }: { latestId?: string; units: Units }) {
  const { display } = useMeasures();
  const receipt = useSelector(receipt$);
  const history = useWorkoutHistory();
  const workout = history[history.length - 1];
  if (!receipt || !workout || latestId !== receipt.id || workout.id !== receipt.id) return null;
  const summary = workoutStats(workout);
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <View style={styles.content}>
        <Text style={styles.title}>DAY {workout.day} SAVED · {summary.logged}/{summary.total} SETS</Text>
        {receipt.wins.map(win => (
          <View key={win.key}>
            <Text style={styles.title}>
              {win.kind === "best" ? "PERSONAL BEST" : win.previous == null ? "PROGRAM RECORD" : "CYCLE TARGET MET"}
            </Text>
            <Text style={styles.load}>
              {win.name} · {win.key.startsWith("chinups") ? "+" : ""}{display(win.weight)} {units}
            </Text>
            <Text style={styles.detail}>
              {win.sets} sets × {win.reps} reps
              {win.kind === "best" && win.previous != null
                ? `  ·  +${display(win.weight - win.previous)} ${units} vs best`
                : ""}
            </Text>
          </View>
        ))}
        <WorkoutReportButton workout={workout} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss celebration"
        onPress={dismissCelebration} style={styles.close}>
        <Text style={styles.closeText}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", backgroundColor: colors.prGlow, paddingLeft: 16,
    borderLeftWidth: 3, borderLeftColor: colors.pr, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  content: { flex: 1, gap: 8, paddingTop: 14, paddingBottom: 2 },
  title: { fontFamily: fonts.monoBold, letterSpacing: 1.3, fontSize: 11, color: colors.pr },
  load: { fontFamily: fonts.display, color: colors.text, fontSize: 26, marginVertical: 2 },
  detail: { fontFamily: fonts.medium, fontSize: 14, color: colors.pr },
  close: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  closeText: { color: colors.text, fontSize: 24, fontFamily: fonts.regular },
});
