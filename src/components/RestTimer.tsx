import React, { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { GuideButton } from "./ExerciseGuide";
import { usePhoneTimer } from "../hooks/usePhoneTimer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "../theme";
import { formatTime } from "../utils/date";

interface RestTimerProps {
  endAt: number;
  secondsLeft: number;
  totalDuration: number;
  isComplete: boolean;
  progress: number;
  onDismiss: () => void;
  onAdjust: (seconds: number) => void;
  liftKey: string;
  nextExercise: string;
  prescription: string;
  plates: string | null;
}

export function RestTimer({
  endAt,
  secondsLeft,
  totalDuration,
  isComplete,
  progress,
  onDismiss,
  onAdjust,
  liftKey,
  nextExercise,
  prescription,
  plates,
}: RestTimerProps) {
  const insets = useSafeAreaInsets();
  const phone = usePhoneTimer(endAt, totalDuration);
  const [expanded, setExpanded] = useState(false);
  const color = isComplete ? colors.green : colors.accentHot;
  const time = formatTime(secondsLeft);

  const adjustment = (delta: number) => (
    <TouchableOpacity
      key={delta}
      style={styles.adjust}
      onPress={() => onAdjust(delta)}
      accessibilityRole="button"
      accessibilityLabel={`${delta < 0 ? "Subtract" : "Add"} ${Math.abs(delta)} seconds`}
    >
      <Text style={styles.buttonText}>
        {delta < 0 ? "−" : "+"}
        {Math.abs(delta) === 60 ? "1m" : "30s"}
      </Text>
    </TouchableOpacity>
  );

  const progressLine = (
    <View style={styles.track}>
      <View style={{ height: 3, width: `${progress * 100}%`, backgroundColor: color }} />
    </View>
  );

  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.expand}
          onPress={() => setExpanded(true)}
          accessibilityRole="button"
          accessibilityLabel={
            isComplete ? "Expand rest timer, ready" : `Expand rest timer, ${time} remaining`
          }
        >
          {!phone?.floatTimer && (
            <Text style={[styles.label, { color }]}>{isComplete ? "READY" : "REST"}</Text>
          )}
          <Text style={[styles.time, { color }]}>{time}</Text>
          <Text style={styles.expandIcon}>↗</Text>
        </TouchableOpacity>
        {phone?.floatTimer && (
          <TouchableOpacity
            style={styles.float}
            accessibilityLabel="Float rest timer"
            accessibilityHint="Keep the countdown in a movable window while using another app"
            accessibilityRole="button"
            onPress={phone.floatTimer}
          >
            <Text style={[styles.buttonText, { color }]}>FLOAT</Text>
          </TouchableOpacity>
        )}
        {!isComplete && adjustment(-30)}
        {!isComplete && adjustment(30)}
        <TouchableOpacity
          style={styles.dismiss}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={isComplete ? "Dismiss rest timer" : "Skip rest"}
        >
          <Text style={styles.buttonText}>
            {isComplete ? "CLOSE" : phone?.floatTimer ? "END" : "END REST"}
          </Text>
        </TouchableOpacity>
      </View>
      {progressLine}

      {expanded && (
        <Modal animationType="fade" visible onRequestClose={() => setExpanded(false)}>
          <View
            style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }]}
          >
            <View style={styles.fullTop}>
              <Text style={[styles.label, { color }]}>REST · BETWEEN SETS</Text>
              <TouchableOpacity
                style={styles.minimize}
                onPress={() => setExpanded(false)}
                accessibilityRole="button"
                accessibilityLabel="Minimize rest timer"
              >
                <Text style={styles.buttonText}>MINIMIZE</Text>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.fullContent}>
              <Text style={[styles.label, { color }]}>{isComplete ? "READY" : "REMAINING"}</Text>
              <Text style={[styles.clock, { color }]} numberOfLines={1} adjustsFontSizeToFit>
                {time}
              </Text>
              <Text style={styles.target}>OF {formatTime(totalDuration)}</Text>
              {progressLine}
              {phone && (
                <View style={styles.phoneActions}>
                  {phone.floatTimer && (
                    <TouchableOpacity
                      style={styles.float}
                      onPress={phone.floatTimer}
                      accessibilityRole="button"
                      accessibilityLabel="Float timer over other apps"
                    >
                      <Text style={[styles.buttonText, { color }]}>FLOAT TIMER</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.float}
                    onPress={phone.openSettings}
                    accessibilityRole="button"
                    accessibilityLabel="Rest timer notification settings"
                  >
                    <Text style={styles.buttonText}>
                      {phone.notificationsBlocked ? "NOTIFICATIONS OFF ›" : "NOTIFICATIONS ›"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <View style={styles.preview}>
                <View style={styles.targetRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>UP NEXT</Text>
                    <Text style={styles.exercise}>{nextExercise.toUpperCase()}</Text>
                  </View>
                  <GuideButton name={nextExercise} liftKey={liftKey} context="rest" />
                </View>
                <Text style={styles.prescription}>{prescription}</Text>
                {plates && <Text style={styles.plates}>{plates}</Text>}
              </View>
            </ScrollView>
            {!isComplete && (
              <View style={styles.actions}>{[-60, -30, 30, 60].map(adjustment)}</View>
            )}
            <TouchableOpacity
              style={[styles.cta, { backgroundColor: color }]}
              onPress={onDismiss}
              accessibilityRole="button"
              accessibilityLabel={isComplete ? "Continue workout" : "Skip rest"}
            >
              <Text style={styles.ctaText}>{isComplete ? "CONTINUE" : "SKIP REST"}</Text>
            </TouchableOpacity>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, gap: 6 },
  expand: {
    flex: 1,
    minHeight: 50,
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    paddingLeft: 2,
  },
  label: { fontFamily: fonts.mono, letterSpacing: 1.2, fontSize: 11, color: colors.textSecondary },
  time: { fontFamily: fonts.display, fontSize: 26, lineHeight: 34 },
  expandIcon: { color: colors.text, fontSize: 16 },
  adjust: {
    minWidth: 48,
    minHeight: 44,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceElevated,
  },
  phoneActions: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 14 },
  float: {
    minHeight: 44,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderColor: colors.hairlineStrong,
    borderWidth: 1,
  },
  dismiss: { minWidth: 50, minHeight: 44, alignItems: "center", justifyContent: "center" },
  buttonText: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 12 },
  track: { height: 3, backgroundColor: colors.hairlineStrong },
  full: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  fullTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 60,
  },
  minimize: {
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: "center",
    backgroundColor: colors.surfaceElevated,
  },
  fullContent: { flexGrow: 1, justifyContent: "center", paddingVertical: 16 },
  clock: { fontFamily: fonts.display, fontSize: 132, lineHeight: 164, textAlign: "center" },
  target: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: 20,
  },
  targetRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  preview: { borderBottomWidth: 1, borderBottomColor: colors.hairlineStrong, paddingVertical: 24 },
  exercise: { fontFamily: fonts.display, fontSize: 32, marginTop: 6, color: colors.text },
  prescription: { fontFamily: fonts.bold, fontSize: 20, color: colors.text, marginTop: 4 },
  plates: { color: colors.textSecondary, fontFamily: fonts.mono, fontSize: 13, marginTop: 8 },
  actions: { flexDirection: "row", justifyContent: "space-between", gap: 6, marginVertical: 12 },
  cta: { minHeight: 64, justifyContent: "center", alignItems: "center" },
  ctaText: { fontFamily: fonts.display, fontSize: 24, color: colors.textInverse },
});
