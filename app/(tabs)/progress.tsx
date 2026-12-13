import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTrainingCycle } from "../../src/hooks/useTrainingPlan";
import { useSelector } from "@legendapp/state/react";
import { WeeklyReport } from "../../src/components/WeeklyReport";
import { LiftHistory } from "../../src/components/LiftHistory";
import { recentSwaps } from "../../src/workoutProgress";
import { NextTargets } from "../../src/components/NextTargets";
import { useWorkoutHistory } from "../../src/hooks/useWorkoutHistory";
import { profile$ } from "../../src/lib/store";
import {
  ProgressChart,
  Sparkline,
  getGroupedChartDataPoints,
} from "../../src/components/ProgressChart";
import { MuscleHeatmap } from "../../src/components/MuscleHeatmap";
import { colors, fonts, forgeStyles } from "../../src/theme";

// Grouped lift definitions for the selector
const LIFT_GROUPS = [
  { label: "BENCH", keys: ["bench_4", "bench_8"] },
  { label: "SQUAT", keys: ["squat_4", "squat_8"] },
  { label: "DEAD", keys: ["deadlift_4"] },
  { label: "OHP", keys: ["ohp_4", "ohp_8"] },
  { label: "ROW", keys: ["bb_rows_4", "bb_rows_8"] },
] as const;

const SECTIONS = ["Week", "Targets", "Strength"] as const;

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const selected = SECTIONS.find(name => name === section) ?? SECTIONS[0];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.sections} accessibilityRole="tablist">
        {SECTIONS.map(name => (
          <TouchableOpacity key={name} style={[styles.section, name === selected && styles.selected]}
            onPress={() => router.setParams({ section: name })}
            accessibilityRole="tab" accessibilityState={{ selected: selected === name }}>
            <Text style={[styles.sectionName, name === selected && styles.selectedName]}>{name.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {selected === "Strength" ? <StrengthView /> : (
        <ScrollView key={selected} contentContainerStyle={{ paddingBottom: 40 }}>
          {selected === "Week" ? <WeeklyReport /> : <NextTargets />}
        </ScrollView>
      )}
    </View>
  );
}

function StrengthView() {
  const router = useRouter();
  const profile = useSelector(profile$) as { units: string } | undefined;
  const cycleState = useTrainingCycle();
  const history = useWorkoutHistory();
  const { width: screenWidth } = useWindowDimensions();
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);

  const units = profile?.units ?? "lb";
  const hasHistory = history.length > 0;
  const swaps = useMemo(() => recentSwaps(history), [history]);
  const selectedGroup = LIFT_GROUPS[selectedGroupIdx];

  // Compute weeks of data
  const weeksOfData = useMemo(() => {
    if (history.length < 2) return 0;
    const first = new Date(history[0].date);
    const last = new Date(history[history.length - 1].date);
    return Math.max(1, Math.round((last.getTime() - first.getTime()) / (7 * 24 * 60 * 60 * 1000)));
  }, [history]);

  // Compute all lift group data once
  const allGroupData = useMemo(() => {
    return LIFT_GROUPS.map((group) => {
      const points = getGroupedChartDataPoints(group.keys as unknown as string[], history);
      const current = points.length > 0 ? points[points.length - 1].est1RM : 0;
      const first = points.length > 0 ? points[0].est1RM : 0;
      return { ...group, points, current, delta: current - first };
    });
  }, [history]);

  // Hero 1RM for selected lift group
  const heroData = useMemo(() => {
    const group = allGroupData[selectedGroupIdx];
    if (!group || group.points.length === 0) return { current: 0, delta: 0 };
    return { current: group.current, delta: group.delta };
  }, [allGroupData, selectedGroupIdx]);

  // All lifts at a glance
  const allLiftsGlance = useMemo(() => {
    return allGroupData.map((g) => ({
      label: g.label,
      current: g.current,
      delta: g.delta,
      sparkData: g.points.map((p) => p.est1RM),
    }));
  }, [allGroupData]);

  if (!hasHistory) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyLabel}>PROGRESS</Text>
        <Text style={styles.emptyMessage}>
          Complete your first workout to see progress
        </Text>
        <TouchableOpacity
          style={styles.emptyCta}
          onPress={() => router.navigate("/(tabs)")}
          activeOpacity={0.8}
        >
          <Text style={styles.emptyCtaText}>GO TO TODAY</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      {/* Header slab */}
      <View style={forgeStyles.headerSlab}>
        <Text style={forgeStyles.fLabel}>
          PROGRESS {"·"} {weeksOfData} WK
        </Text>
        <Text style={forgeStyles.fDisplay}>
          1RM TREND<Text style={forgeStyles.accentDot}>.</Text>
        </Text>
      </View>

      {/* Lift selector breadcrumb row */}
      <View style={forgeStyles.selectorRow}>
        {LIFT_GROUPS.map((group, idx) => {
          const isActive = idx === selectedGroupIdx;
          const isLast = idx === LIFT_GROUPS.length - 1;
          return (
            <TouchableOpacity
              key={group.label}
              style={[
                forgeStyles.selectorTab,
                isActive && forgeStyles.selectorTabActive,
                !isLast && forgeStyles.selectorTabBorder,
              ]}
              onPress={() => setSelectedGroupIdx(idx)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  forgeStyles.selectorText,
                  isActive && forgeStyles.selectorTextActive,
                ]}
              >
                {group.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Hero number slab */}
      <View style={styles.heroSlab}>
        <View style={styles.heroRow}>
          <Text style={styles.heroNumber}>{heroData.current || "—"}</Text>
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaLabel}>
              EST 1RM {"·"} {units.toUpperCase()} {"·"} EPLEY
            </Text>
            {heroData.delta !== 0 && (
              <Text
                style={[
                  styles.heroDelta,
                  { color: heroData.delta > 0 ? colors.accent : colors.red },
                ]}
              >
                {heroData.delta > 0 ? "↗" : "↘"} {heroData.delta > 0 ? "+" : ""}
                {heroData.delta} {units.toUpperCase()}
              </Text>
            )}
          </View>
        </View>

        {/* Chart */}
        <View style={styles.chartWrap}>
          <ProgressChart
            exerciseKeys={selectedGroup.keys as unknown as string[]}
            history={history}
            units={units}
            width={screenWidth}
          />
        </View>
      </View>

      {/* All lifts at a glance */}
      <View style={styles.glanceSection}>
        {allLiftsGlance.map((lift) => (
          <View key={lift.label} style={styles.glanceRow}>
            <View style={styles.glanceName}>
              <Text style={styles.glanceNameText}>{lift.label}</Text>
              <Text style={styles.glanceNameSub}>EST 1RM</Text>
            </View>
            <View style={styles.glanceSparkline}>
              <Sparkline data={lift.sparkData} />
            </View>
            <Text style={styles.glance1RM}>{lift.current || "—"}</Text>
            <Text
              style={[
                styles.glanceDelta,
                {
                  color:
                    lift.delta > 0 ? colors.accent : lift.delta < 0 ? colors.red : colors.textTertiary,
                },
              ]}
            >
              {lift.delta > 0 ? "+" : ""}
              {lift.delta !== 0 ? lift.delta : "—"}
            </Text>
          </View>
        ))}
      </View>

      {swaps.length > 0 && (
        <View style={styles.swapSection}>
          <Text style={[styles.sectionLabel, styles.swapHeading]}>SWAP HISTORY</Text>
          {swaps.map(({ lift, previous }) => (
            <View style={styles.swapRow} key={lift.key}>
              <View style={{ flex: 1 }}>
                <Text style={styles.swapName}>{lift.name}</Text>
                <Text style={styles.swapDetails}>{lift.reps} REPS · {previous[0].date}</Text>
              </View>
              <View style={{ width: 84 }}>
                <LiftHistory exercise={lift} previous={previous} units={units} short />
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Muscle Heatmap */}
      {cycleState && (
        <View style={styles.heatmapSection}>
          <Text style={styles.sectionLabel}>MUSCLES THIS WEEK</Text>
          <MuscleHeatmap history={history} cycleState={cycleState} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  swapHeading: { color: "#B9B4AA" },
  swapSection: { paddingHorizontal: 16, paddingTop: 22 },
  swapRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 9,
    borderBottomWidth: 1, borderBottomColor: colors.hairline },
  swapName: { fontFamily: fonts.semiBold, color: colors.text, fontSize: 16 },
  swapDetails: { fontFamily: fonts.mono, color: "#B9B4AA", fontSize: 11, marginTop: 3 },
  sections: { flexDirection: "row", borderBottomWidth: 1, borderColor: colors.hairline },
  section: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center",
    borderBottomWidth: 2, borderBottomColor: "transparent" },
  selected: { borderBottomColor: colors.accent },
  sectionName: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.monoBold, letterSpacing: 1 },
  selectedName: { color: colors.text },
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

  // Hero slab
  heroSlab: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 16,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  heroNumber: {
    fontFamily: fonts.display,
    fontSize: 96,
    color: colors.text,
    lineHeight: 116,
  },
  heroMeta: {
    alignItems: "flex-end",
    paddingBottom: 8,
  },
  heroMetaLabel: {
    fontFamily: fonts.mono,
    fontSize: 9,
    color: colors.textTertiary,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  heroDelta: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.accent,
  },
  chartWrap: {
    alignItems: "center",
  },

  // All lifts at a glance
  glanceSection: {
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  glanceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineSoft,
  },
  glanceName: {
    width: 80,
  },
  glanceNameText: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.text,
  },
  glanceNameSub: {
    fontFamily: fonts.mono,
    fontSize: 9,
    color: colors.textTertiary,
    letterSpacing: 1,
    marginTop: 1,
  },
  glanceSparkline: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  glance1RM: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.text,
    width: 60,
    textAlign: "right",
  },
  glanceDelta: {
    fontFamily: fonts.mono,
    fontSize: 10,
    width: 50,
    textAlign: "right",
    letterSpacing: 0.5,
  },

  // Heatmap
  heatmapSection: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  sectionLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    color: colors.textTertiary,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginBottom: 8,
  },
});
