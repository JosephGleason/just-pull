import { pairedLift, eachWeight } from "../../src/setEntry";
import React, { useState, useMemo } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { scheduledName } from "../../src/swaps";
import { volume } from "../../src/measures";
import { useWorkoutHistory } from "../../src/hooks/useWorkoutHistory";
import { editSavedSet } from "../../src/hooks/useWorkout";
import { dismissCelebration } from "../../src/components/RecordCelebration";
import { WorkoutReportButton } from "../../src/components/WorkoutComparison";
import { SetEditor } from "../../src/components/SetEditor";
import { useMeasures } from "../../src/hooks/useMeasures";
import { durationLabel, elapsedClock, workoutSeconds } from "../../src/utils/date";
import { recordCount } from "../../src/records";
import { CalendarGrid } from "../../src/components/CalendarGrid";
import { ExerciseLog, WorkoutLogRow } from "../../src/types";
import { colors, fonts, forgeStyles } from "../../src/theme";

const MONTH_NAMES_SHORT = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

const MONTH_NAMES_FULL = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

const DAY_LABELS: Record<number, string> = {
  1: "Day 1 — Pull",
  2: "Day 2 — Push",
  3: "Day 3 — Legs/Shoulders",
  5: "Day 5 — Upper",
  6: "Day 6 — Lower/Shoulders",
};

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return `${MONTH_NAMES_SHORT[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}`;
}

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { display, units: unit } = useMeasures();
  const units = unit.toUpperCase();
  const history = useWorkoutHistory();

  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Build a set of ISO date strings from history
  const workoutDates = useMemo<Set<string>>(() => {
    const set = new Set<string>();
    for (const workout of history) {
      if (workout.date) set.add(workout.date);
    }
    return set;
  }, [history]);

  // Build PR dates set
  const prDates = useMemo<Set<string>>(() => {
    const set = new Set<string>();
    for (const workout of history) {
      if (recordCount(workout)) set.add(workout.date);
    }
    return set;
  }, [history]);

  // Find the workout for the selected date
  const selectedWorkout = useMemo<WorkoutLogRow | null>(() => {
    if (!selectedDate) return null;
    const matches = history.filter((w) => w.date === selectedDate);
    if (matches.length === 0) return null;
    return matches.find(w => w.id === selectedId) ?? matches[matches.length - 1];
  }, [selectedDate, selectedId, history]);

  // Monthly stats
  const monthStats = useMemo(() => {
    const monthStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;
    const monthWorkouts = history.filter((w) => w.date.startsWith(monthStr));
    const sessions = monthWorkouts.length;
    let totalVolume = 0;
    let totalPRs = 0;
    for (const w of monthWorkouts) {
      totalPRs += recordCount(w);
      totalVolume += volume(w.exercises);
    }
    return { sessions, volume: display(totalVolume), prs: totalPRs };
  }, [history, currentMonth, currentYear, display]);

  // Session list for current month (reverse chronological)
  const monthSessions = useMemo(() => {
    const monthStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;
    return history
      .filter((w) => w.date.startsWith(monthStr))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [history, currentMonth, currentYear]);

  function handlePrevMonth() {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
    setSelectedDate(null);
  }

  function handleNextMonth() {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
    setSelectedDate(null);
  }

  function handleSelectDate(date: string, id?: string) {
    setSelectedDate(prev => prev === date && (!id || id === selectedWorkout?.id) ? null : date);
    setSelectedId(id ?? null);
  }

  function formatVolume(v: number): string {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
    return String(Number(v.toFixed(2)));
  }

  if (history.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyLabel}>HISTORY</Text>
        <Text style={styles.emptyMessage}>
          Your workout history will appear here
        </Text>
        <TouchableOpacity
          style={styles.emptyCta}
          onPress={() => router.navigate("/(tabs)")}
          activeOpacity={0.8}
        >
          <Text style={styles.emptyCtaText}>START TRAINING</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const prevMonthIdx = currentMonth === 0 ? 11 : currentMonth - 1;
  const nextMonthIdx = currentMonth === 11 ? 0 : currentMonth + 1;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 40 }}
    >
      {/* Header slab */}
      <View style={styles.headerSlab}>
        <View style={styles.headerLeft}>
          <Text style={forgeStyles.fLabel}>HISTORY</Text>
          <Text style={forgeStyles.fDisplay}>
            {MONTH_NAMES_FULL[currentMonth].slice(0, 3)} {currentYear}
            <Text style={forgeStyles.accentDot}>.</Text>
          </Text>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={handlePrevMonth}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Previous month"
            accessibilityRole="button"
          >
            <Text style={styles.monthNav}>
              {"◂"} {MONTH_NAMES_SHORT[prevMonthIdx]}
            </Text>
          </TouchableOpacity>
          <Text style={styles.monthNavSep}> {"·"} </Text>
          <TouchableOpacity
            onPress={handleNextMonth}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Next month"
            accessibilityRole="button"
          >
            <Text style={styles.monthNav}>
              {MONTH_NAMES_SHORT[nextMonthIdx]} {"▸"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Calendar */}
      <CalendarGrid
        workoutDates={workoutDates}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        month={currentMonth}
        year={currentYear}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        prDates={prDates}
      />

      {/* Glance stats */}
      <View style={styles.glanceStats}>
        <View style={[styles.glanceStat, styles.glanceStatBorder]}>
          <Text style={styles.glanceStatLabel}>SESSIONS</Text>
          <Text style={styles.glanceStatNum}>{monthStats.sessions}</Text>
          <Text style={styles.glanceStatSub}>THIS MONTH</Text>
        </View>
        <View style={[styles.glanceStat, styles.glanceStatBorder]}>
          <Text style={styles.glanceStatLabel}>VOLUME</Text>
          <Text style={styles.glanceStatNum}>{formatVolume(monthStats.volume)}</Text>
          <Text style={styles.glanceStatSub}>TOTAL {units}</Text>
        </View>
        <View style={styles.glanceStat}>
          <Text style={styles.glanceStatLabel}>PRS</Text>
          <Text style={styles.glanceStatNum}>{monthStats.prs}</Text>
          <Text style={styles.glanceStatSub}>RECORDS</Text>
        </View>
      </View>

      {/* Session list */}
      <View style={styles.sessionList}>
        {monthSessions.map((workout) => {
          const totalSets = workout.exercises.reduce(
            (acc, ex) => acc + ex.sets.length,
            0
          );
          const expanded = selectedWorkout?.id === workout.id;
          const hasPR = recordCount(workout) > 0;
          const liftNames = workout.exercises
            .filter(ex => ex.sets.length)
            .map((ex) => ex.name)
            .slice(0, 3)
            .join(", ");
          const dayLabel =
            DAY_LABELS[workout.day] ?? `Day ${workout.day}`;
          const duration = durationLabel(workoutSeconds(workout));

          return (
            <View key={workout.id}>
              <TouchableOpacity
                style={styles.sessionRow}
                onPress={() => handleSelectDate(workout.date, workout.id)}
                accessibilityRole="button"
                accessibilityLabel={`Open workout ${workout.date}, ${liftNames}`}
                accessibilityState={{ expanded }}
                activeOpacity={0.7}
              >
                <View style={styles.sessionDate}>
                  <Text style={styles.sessionDateText}>
                    {formatDateLabel(workout.date)}
                  </Text>
                </View>
                <View style={styles.sessionInfo}>
                  <Text style={styles.sessionDayLabel}>{dayLabel}</Text>
                  <Text style={styles.sessionDetails}>
                    {totalSets} {totalSets === 1 ? "set" : "sets"} {"·"} {duration} {"·"} {liftNames}
                  </Text>
                </View>
                <View style={styles.sessionRight}>
                  {hasPR && (
                    <View style={styles.prBadge}>
                      <Text style={styles.prBadgeText}>PR</Text>
                    </View>
                  )}
                  <Text style={styles.chevron}>{expanded ? "▾" : "▸"}</Text>
                </View>
              </TouchableOpacity>
              {expanded && <SessionDetail workout={workout} />}
            </View>
          );
        })}
      </View>

    </ScrollView>
  );
}

function SessionDetail({ workout }: { workout: WorkoutLogRow }) {
  const { display, units } = useMeasures();
  const [editing, setEditing] = useState<{ lift: ExerciseLog; index: number } | null>(null);
  const performed = workout.exercises.filter(ex => ex.sets.length);
  const elapsed = workoutSeconds(workout);
  return (
    <View style={styles.detailPanel}>
      <Text style={styles.detailHeader}>
        Day {workout.day} {"·"} Week {workout.week} {"·"}{" "}
        Cycle {workout.cycle}
      </Text>

      <Text style={styles.duration}>
        {elapsed == null ? "Duration wasn’t recorded" : `Duration  ${elapsedClock(elapsed)}  ·  Includes rests`}
      </Text>
      <WorkoutReportButton workout={workout} />
      <Text style={styles.editHint}>TAP A SET TO EDIT · {units.toUpperCase()}</Text>
      {editing && <SetEditor key={workout.id} saved lifts={[editing.lift]} initial={editing}
        onClose={() => setEditing(null)}
        onSave={change => {
          if (!editSavedSet(workout.id, change)) return false;
          dismissCelebration();
          return true;
        }} />}
      {performed.map((ex, ei) => (
        <View
          key={ei}
          style={[
            styles.detailExercise,
            ei < performed.length - 1 &&
              styles.detailExerciseBorder,
          ]}
        >
          <Text style={styles.detailExName}>{ex.name}</Text>
          {!!ex.replaces && <Text style={styles.substitute}>SWAP FOR {scheduledName(ex).toUpperCase()}{pairedLift(ex) ? " · TOTAL WEIGHT" : ""}</Text>}
          <View style={styles.detailSets}>
            {ex.sets.map((s, si) => (
              <TouchableOpacity key={si} style={styles.setTile} accessibilityRole="button"
                accessibilityLabel={`Edit ${ex.name} set ${si + 1}, ${display(s.weight)} ${units} for ${s.reps} reps`}
                onPress={() => setEditing({ lift: { ...ex, sets: ex.sets.map(set => ({ ...set })) }, index: si })}>
                <Text style={[styles.detailSetText, s.failed && { color: colors.red }]}>
                  {s.failed ? "✗ " : ""}{display(s.weight)}{"×"}{s.reps}{s.is_amrap ? "*" : ""}
                  {s.is_pr && <Text style={styles.detailPR}> PR</Text>}
                  {pairedLift(ex) && <Text style={styles.each}>{`\n${eachWeight(display(s.weight))} each`}</Text>}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  emptyLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    color: colors.textTertiary,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: 15,
    textAlign: "center",
  },
  emptyCta: {
    backgroundColor: colors.accent,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 0,
    marginTop: 20,
  },
  emptyCtaText: {
    color: colors.textInverse,
    fontFamily: fonts.monoBold,
    fontSize: 10,
    letterSpacing: 1.4,
  },

  // Header slab
  headerSlab: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerLeft: {},
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 6,
  },
  monthNav: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textSecondary,
  },
  monthNavSep: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textTertiary,
  },

  // Glance stats
  glanceStats: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  glanceStat: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
  },
  glanceStatBorder: {
    borderRightWidth: 1,
    borderRightColor: colors.hairline,
  },
  glanceStatLabel: {
    fontFamily: fonts.mono,
    fontSize: 9,
    color: colors.textTertiary,
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  glanceStatNum: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 44,
    color: colors.text,
  },
  glanceStatSub: {
    fontFamily: fonts.mono,
    fontSize: 9,
    color: colors.textTertiary,
    letterSpacing: 1,
    marginTop: 2,
  },

  // Session list
  sessionList: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineSoft,
  },
  sessionDate: {
    width: 60,
  },
  sessionDateText: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textSecondary,
    letterSpacing: 1.4,
  },
  sessionInfo: {
    flex: 1,
    paddingHorizontal: 8,
  },
  sessionDayLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.text,
  },
  sessionDetails: {
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 16,
    color: "#B9B4AA",
    marginTop: 2,
    letterSpacing: 0.3,
  },
  sessionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  prBadge: {
    borderWidth: 1,
    borderColor: colors.pr,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 0,
  },
  prBadgeText: {
    fontFamily: fonts.mono,
    fontSize: 9,
    color: colors.pr,
    letterSpacing: 2,
  },
  chevron: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.textTertiary,
  },

  // Detail panel
  detailPanel: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginTop: 8,
  },
  detailHeader: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.text,
    marginBottom: 12,
  },
  detailExercise: {
    paddingVertical: 8,
  },
  detailExerciseBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineSoft,
  },
  each: { fontSize: 11, color: "#B9B4AA", fontFamily: fonts.mono },
  substitute: { color: colors.accentHot, fontFamily: fonts.mono, fontSize: 11, marginBottom: 4 },
  detailExName: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.text,
    marginBottom: 4,
  },
  duration: { color: colors.textSecondary, fontFamily: fonts.mono, fontSize: 12, marginBottom: 12 },
  editHint: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 1 },
  setTile: { minHeight: 44, minWidth: 54, justifyContent: "center", alignItems: "center",
    paddingHorizontal: 9, backgroundColor: colors.surfaceTertiary, borderBottomWidth: 1, borderColor: colors.hairlineStrong },
  detailSets: {
    gap: 6,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  detailSetText: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: "#B9B4AA",
  },
  detailPR: {
    color: colors.pr,
    fontFamily: fonts.monoBold,
  },
});
