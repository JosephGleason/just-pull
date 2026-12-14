import { pairedLift } from "../setEntry";
import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { ExerciseLog, Units } from "../types";
import { scheduledName } from "../swaps";
import { colors, fonts } from "../theme";

interface WorkoutSummaryProps {
  exercises: ExerciseLog[];
  units: Units;
  elapsed: string;
  totalVolume: number;
  targets: number[];
  onEdit: (index: number) => void;
  onResume: (index: number) => void;
  onFinish: () => void;
  onDiscard: () => void;
  isFirstWorkout?: boolean;
}

export function WorkoutSummary({
  exercises,
  units,
  elapsed,
  totalVolume,
  targets,
  onResume,
  onEdit,
  onFinish,
  onDiscard,
  isFirstWorkout,
}: WorkoutSummaryProps) {
  const totalSets = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const prsHit = exercises.filter((ex) => ex.sets.some((set) => set.is_pr)).map((ex) => ex.name);
  const prCount = prsHit.length;

  // Build set dots for each exercise
  const getSetDots = (ex: ExerciseLog) =>
    ex.sets.map((set) => ({
      isPr: set.is_pr,
      isFailed: set.failed === true,
    }));

  // Format set summary string, e.g. "215x6 · 215x6 · 215x8*"
  const formatSets = (ex: ExerciseLog) =>
    ex.sets
      .map((s) => {
        const star = s.is_pr ? "★" : "";
        const fail = s.failed ? "✗" : "";
        return `${fail}${s.weight}×${s.reps}${star}`;
      })
      .join(" · ");

  const remaining = exercises.reduce((n, ex, i) => n + Math.max(0, targets[i] - ex.sets.length), 0);

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        {/* ── HEADER SLAB ── */}
        <View style={styles.headerSlab}>
          <Text style={styles.headerLabel}>
            {remaining ? "SESSION · REVIEW" : "SESSION · COMPLETE"}  ·  {elapsed}
          </Text>
          <Text style={styles.headerTitle}>
            {remaining ? "REVIEW" : isFirstWorkout ? "FIRST WORKOUT" : "WORKOUT"}
            <Text style={styles.headerPeriod}>.</Text>
          </Text>
          {remaining > 0 && (
            <Text style={styles.reviewHint}>
              {totalSets === 0
                ? "No sets logged. Return to a lift or discard this empty session. Your training day stays the same."
                : `${remaining} ${remaining === 1 ? "set" : "sets"} left. Finishing early saves your logged sets and moves you to the next training day.`}
            </Text>
          )}
          {isFirstWorkout && !remaining && (
            <Text style={styles.headerSubtitle}>You’re on your way.</Text>
          )}
        </View>

        {/* ── STATS GRID ── */}
        <View style={styles.statsGrid}>
          <View style={styles.statCell}>
            <Text style={styles.statLabel}>SETS</Text>
            <Text style={styles.statValue}>{totalSets}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statLabel} numberOfLines={1} adjustsFontSizeToFit>VOLUME · {units.toUpperCase()}</Text>
            <Text style={[styles.statValue, styles.volume]} numberOfLines={1} adjustsFontSizeToFit>
              {totalVolume >= 1000 ? `${(totalVolume / 1000).toFixed(1)}k` : Number(totalVolume.toFixed(2))}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statLabel}>PRS</Text>
            <Text style={[styles.statValue, prCount > 0 && { color: colors.pr }]}>{prCount}</Text>
          </View>
        </View>

        {/* ── PR CALLOUT SLAB ── */}
        {prsHit.length > 0 && (
          <View style={styles.prCallout}>
            <Text style={styles.prCalloutLabel}>RECORD ON SAVE</Text>
            {prsHit.map((name) => (
              <Text key={name} style={styles.prCalloutName}>
                {name}
              </Text>
            ))}
          </View>
        )}

        {/* ── SET LOG ── */}
        <View style={styles.setLog}>
          {exercises.map((ex, i) => {
            const dots = getSetDots(ex);
            const open = ex.sets.length < targets[i];
            return (
              <View key={ex.key} style={styles.setLogRow}>
                <Text style={styles.setLogIndex}>{i + 1}</Text>
                <TouchableOpacity style={styles.setLogInfo} disabled={!ex.sets.length}
                  accessibilityRole={ex.sets.length ? "button" : undefined}
                  accessibilityLabel={ex.sets.length ? `Edit ${ex.name} sets` : undefined}
                  onPress={() => onEdit(i)}>
                  <Text style={styles.setLogName}>{ex.name}</Text>
                  {!!ex.replaces && <Text style={styles.substitute}>SWAP FOR {scheduledName(ex).toUpperCase()}{pairedLift(ex) ? " · TOTAL WEIGHT" : ""}</Text>}
                  <Text style={styles.setLogDetail}>{formatSets(ex) || "No sets logged"}</Text>
                  {!!ex.sets.length && <Text style={styles.editLink}>EDIT SETS ›</Text>}
                </TouchableOpacity>
                {open ? (
                  <TouchableOpacity
                    style={styles.resume}
                    onPress={() => onResume(i)}
                    accessibilityRole="button"
                    accessibilityLabel={`Return to ${ex.name}, ${ex.sets.length} of ${targets[i]} sets logged`}
                  >
                    <Text style={styles.resumeText}>
                      RETURN · {ex.sets.length}/{targets[i]}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.setLogDots}>
                    {dots.map((d, j) => (
                      <View
                        key={j}
                        style={[
                          styles.setDot,
                          d.isFailed
                            ? styles.setDotFailed
                            : d.isPr
                              ? styles.setDotPr
                              : styles.setDotDone,
                        ]}
                      />
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {/* ── BOTTOM BUTTONS ── */}
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={styles.discardButton}
          onPress={onDiscard}
          activeOpacity={0.8}
          accessibilityLabel="Discard workout"
          accessibilityRole="button"
        >
          <Text style={styles.discardButtonText} numberOfLines={1} adjustsFontSizeToFit>DISCARD</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.sealButton, totalSets === 0 && styles.sealButtonDisabled]}
          onPress={onFinish}
          disabled={totalSets === 0}
          activeOpacity={0.8}
          accessibilityLabel={remaining ? "Finish early" : "Save workout"}
          accessibilityRole="button"
          accessibilityState={{ disabled: totalSets === 0 }}
        >
          <Text style={styles.sealButtonText} numberOfLines={1} adjustsFontSizeToFit>{remaining ? "FINISH EARLY" : "SAVE WORKOUT ✓"}</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },

  /* ── Header slab ── */
  headerSlab: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 16,
  },
  headerLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginBottom: 4,
  },
  headerTitle: {
    fontFamily: fonts.display,
    fontSize: 56,
    color: colors.text,
    textTransform: "uppercase",
    lineHeight: 68,
  },
  headerPeriod: {
    color: colors.accent,
  },
  headerSubtitle: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textTertiary,
    letterSpacing: 1.4,
    marginTop: 4,
  },

  reviewHint: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.text },
  resume: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 8,
    marginLeft: 6,
    backgroundColor: colors.accentGlow,
  },
  resumeText: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12 },

  /* ── Stats grid ── */
  statsGrid: {
    flexDirection: "row",
    marginHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    paddingVertical: 16,
  },
  statCell: {
    flex: 1,
    alignItems: "center",
  },
  statDivider: {
    width: 1,
    backgroundColor: colors.hairline,
  },
  statLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginBottom: 4,
  },
  volume: { width: "95%", textAlign: "center" },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 48,
    color: colors.text,
  },

  /* ── PR callout ── */
  prCallout: {
    backgroundColor: colors.prGlow,
    borderTopWidth: 1,
    borderTopColor: colors.pr,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 0,
  },
  prCalloutLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.pr,
    marginBottom: 6,
  },
  prCalloutName: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    color: colors.text,
    textTransform: "uppercase",
    marginBottom: 2,
  },

  /* ── Set log ── */
  setLog: {
    marginHorizontal: 16,
    marginTop: 16,
  },
  setLogRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineSoft,
  },
  setLogIndex: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textTertiary,
    letterSpacing: 1.4,
    width: 24,
  },
  editLink: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 11, marginTop: 5 },
  setLogInfo: {
    minHeight: 44, justifyContent: "center",
    flex: 1,
  },
  substitute: { color: colors.accentHot, fontFamily: fonts.mono, fontSize: 11, marginTop: 3 },
  setLogName: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.text,
    textTransform: "uppercase",
  },
  setLogDetail: {
    fontFamily: fonts.mono,
    fontSize: 10,
    color: colors.textSecondary,
    letterSpacing: 1.4,
    marginTop: 2,
  },
  setLogDots: {
    flexDirection: "row",
    gap: 3,
    paddingLeft: 8,
  },
  setDot: {
    width: 14,
    height: 6,
    borderRadius: 0,
  },
  setDotDone: {
    backgroundColor: colors.text,
  },
  setDotPr: {
    backgroundColor: colors.pr,
  },
  setDotFailed: {
    backgroundColor: colors.red,
  },

  /* ── Bottom buttons ── */
  buttonRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopColor: colors.hairline, borderTopWidth: 1,
  },
  discardButton: {
    flex: 1,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.red,
    borderRadius: 0,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  discardButtonText: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.red,
    textTransform: "uppercase",
  },
  sealButton: {
    flex: 2,
    backgroundColor: colors.accent,
    borderRadius: 0,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  sealButtonDisabled: {
    opacity: 0.35,
  },
  sealButtonText: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.textInverse,
    textTransform: "uppercase",
  },
});
