import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useTrainingCycle, useExerciseWeights } from "../../src/hooks/useTrainingPlan";
import { syncState } from "@legendapp/state";
import { useSelector } from "@legendapp/state/react";
import { profile$, cycle_state$, current_session$, nutrition$ } from "../../src/lib/store";
import { resumePosition } from "../../src/resume";
import { getSetTargets } from "../../src/workoutProgress";
import { getProgramDay, getSetsForWeek } from "../../src/program";
import { weeklyReport } from "../../src/weeklyReport";
import { earlierCount, scheduledKey } from "../../src/swaps";
import { pairedLift, pairLabel, setLabel } from "../../src/setEntry";
import { usePreparation } from "../../src/hooks/usePreparation";
import { usePlates } from "../../src/hooks/useGym";
import { pairing, partner, pendingEntry, plannedSession, usesBarbell } from "../../src/dayPlan";
import { DayDashboard, PlanRecovery } from "../../src/components/DayDashboard";
import { Preparation } from "../../src/components/Preparation";
import { getTargetWeight, liftTarget } from "../../src/targets";
import { useToday, useWorkoutHistory } from "../../src/hooks/useWorkoutHistory";
import { computeLayoffReturn } from "../../src/layoffReturn";
import { calculateNutrition } from "../../src/hooks/useNutrition";
import { ExerciseCard } from "../../src/components/ExerciseCard";
import { RecordCelebration, dismissCelebration } from "../../src/components/RecordCelebration";
import { BackupStatus } from "../../src/components/BackupStatus";
import { NutritionCard } from "../../src/components/NutritionCard";
import { useLoadFit, useMeasures } from "../../src/hooks/useMeasures";
import { NutritionInput, CurrentSessionData } from "../../src/types";
import { colors, fonts, spacing } from "../../src/theme";
import { MS_PER_DAY, toDate } from "../../src/utils/date";

function isChinupsKey(key: string) {
  return key.startsWith("chinups");
}

export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { base, units, display } = useMeasures();
  const cycleState = useTrainingCycle();
  const weights = useExerciseWeights();
  const currentSession = useSelector(current_session$.data) as CurrentSessionData | undefined;
  const preparation = usePreparation(cycleState, base, !!currentSession);
  const [preparing, setPreparing] = useState(false);
  const { ready: platesReady, calculate } = usePlates(units);
  const fit = useLoadFit();
  const nutritionData = useSelector(() => ({ ...nutrition$.get() })) as NutritionInput;
  const history = useWorkoutHistory();
  const today = useToday();
  const [showProgramInfo, setShowProgramInfo] = useState(false);
  const [deloadDismissed, setDeloadDismissed] = useState(false);
  const dateStr = new Date(today + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric",
  }).toUpperCase();
  const layoff = useMemo(
    () => computeLayoffReturn(history.map(w => w.date), toDate(today)),
    [history, today]
  );
  const lastDate = history[history.length - 1]?.date;
  const daysSince = lastDate ? (toDate(today).getTime() - toDate(lastDate).getTime()) / MS_PER_DAY : 0;
  const rampWeeks = layoff.severity === "extended" ? 4 : 3;
  const layoffPct = Math.round(layoff.factor * 100);
  const report = useMemo(() => weeklyReport(history, today), [history, today]);
  const gotCycle = useSelector(() => syncState(cycle_state$).isLoaded.get());
  const isLoading = !useSelector(profile$.units) || (!cycleState && !gotCycle);

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const programDay = cycleState ? getProgramDay(cycleState.next_day) : null;

  if (!cycleState || !units || !programDay) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>
          Set up your weights in Settings to get started.
        </Text>
      </View>
    );
  }

  const nutritionTargets = nutritionData.weight ? calculateNutrition(nutritionData, base) : null;

  const totalWeeks = 3;
  const planSets = programDay.exercises.map(ex => getSetsForWeek(ex, cycleState.week_number, cycleState.is_deload));
  const exerciseCount = planSets.filter(n => n > 0).length;
  const plan = preparation.selected ?? preparation.standard!;
  const source = currentSession ?? plannedSession(cycleState, base, plan)!;
  const targets = getSetTargets(source, cycleState.is_deload);
  const position = resumePosition(source, targets);
  const bookmark = currentSession && position;
  const activeName = bookmark && currentSession?.exercises[bookmark.index]?.name;
  const overview = bookmark
    ? bookmark.review ? "Ready to review" : `Resume · ${activeName ?? "Workout"}`
    : `${exerciseCount} lifts · ${planSets.reduce((n, count) => n + count, 0)} sets`;
  const rows = source.exercises.map((lift, index) => {
    const key = scheduledKey(lift);
    const exercise = programDay.exercises.find(e => e.key === key);
    const target = getTargetWeight(key, weights, cycleState, layoff.factor, fit);
    const pending = pendingEntry(lift, index, position, target);
    const done = lift.sets.length >= targets[index];
    const load = display(done ? lift.sets[lift.sets.length - 1]?.weight ?? pending.load : pending.load);
    const unavailable = !done && platesReady && usesBarbell(lift) && !!load && !calculate(load).available;
    return { key, lift, exercise, index, done, unavailable, load, reps: pending.reps };
  });
  const waiting = rows[position.index];
  const entry = !bookmark || !waiting || bookmark.review ? undefined : waiting.done
    ? `${waiting.lift.name} · All sets logged`
    : `Set ${waiting.lift.sets.length + 1} of ${targets[position.index]} · ${setLabel(waiting.lift, waiting.load, units, waiting.reps)}${waiting.lift.type === "black" ? "+" : ""}`;
  const unavailable = rows.filter(row => row.unavailable).length;
  const canBegin = preparation.ready && !preparation.problem;
  const dayPadded = String(cycleState.next_day).padStart(2, "0");
  const todayLabel = cycleState.is_deload ? "DELOAD" : `DAY ${cycleState.next_day}`;
  return (
    <View style={styles.container}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top }]}
      >
        <RecordCelebration latestId={history[history.length - 1]?.id} units={units} />

        {/* RETURN-FROM-LAYOFF EASING (weight reduction, auto-ramps back) */}
        {layoff.active && !deloadDismissed && (
          <View style={styles.inactivityBanner}>
            <View style={styles.inactivityContent}>
              <Text style={styles.inactivityLabel}>
                EASING BACK · {daysSince} DAYS OFF
              </Text>
              <Text style={styles.inactivityBody}>
                {layoff.restart && !currentSession ? "Your cycle restarts at Week 1, Day 1. " : ""}
                Weights set to {layoffPct}% to ease back in safely (week{" "}
                {layoff.weeksIn + 1} of {rampWeeks}). They ramp to 100%
                automatically — log heavier if you feel good.
              </Text>
            </View>
            <View style={styles.inactivityActions}>
              <Pressable
                style={styles.inactivityDismiss}
                onPress={() => setDeloadDismissed(true)}
              >
                <Text style={styles.inactivityDismissText}>DISMISS</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* HERO SLAB */}
        <View style={styles.heroSlab}>
          <View style={styles.heroLeft}>
            <Text style={styles.heroLabel}>
              {dateStr} {"·"} CYCLE {cycleState.cycle_number} {"·"} WK {cycleState.week_number}/{totalWeeks}
            </Text>
            <Text style={styles.heroDisplay}>
              {todayLabel}
              <Text style={styles.heroPeriod}>.</Text>
            </Text>
            <Text style={styles.heroMono}>
              {overview.toUpperCase()}
            </Text>
          </View>
          <View style={styles.heroRight}>
            <Text style={styles.heroDayLabel}>DAY</Text>
            <Text style={styles.heroDayNum}>{dayPadded}</Text>
          </View>
          {/* Deload badge */}
          {cycleState.is_deload && (
            <View style={styles.deloadBadge}>
              <Text style={styles.deloadText}>DELOAD</Text>
            </View>
          )}
          {/* Info tap target */}
          <Pressable
            onPress={() => setShowProgramInfo(true)}
            hitSlop={12}
            accessibilityLabel="Program information"
            accessibilityRole="button"
            style={styles.infoTap}
          >
            <Text style={styles.infoIcon}>?</Text>
          </Pressable>
        </View>

        {/* HAIRLINE DIVIDER */}
        <View style={styles.hairline} />

        <BackupStatus />

        {preparation.problem ? (
          <PlanRecovery retry={preparation.retry} reset={() => { void preparation.save().catch(preparation.retry); }} />
        ) : preparation.ready && (
          <DayDashboard session={source} targets={targets} position={position} entry={entry} />
        )}

        {!currentSession && unavailable > 0 && (
          <Pressable style={styles.plateAlert} accessibilityRole="button" onPress={() => setPreparing(true)}>
            <Text style={styles.alertText}>Check plates for {unavailable} {unavailable === 1 ? "lift" : "lifts"} · See available weights ›</Text>
          </Pressable>
        )}

        {rows.map(({ key, lift, exercise, index, load, unavailable, done }) => {
          if (!exercise) return null;
          const target = liftTarget(exercise, {
            history, cycle: cycleState, factor: layoff.factor, fit, units, base, weights,
          });
          const paired = pairedLift(lift);
          const pair = pairing(source.pairs, key);
          const mate = pair && rows.find(row => row.key === partner(pair, key));
          const count = earlierCount(lift) + lift.sets.length;
          const custom = target.weight !== null && target.weight !== load;
          const suggestion = lift.replaces ? {
            ...target, weight: load, cue: `Today for ${exercise.name}`,
            reason: `${paired ? pairLabel(load, units) + ". " : ""}${count} of ${target.sets} sets logged. ${bookmark ? "Resume" : "Tap Edit Plan"} and choose Swap to switch back. ${exercise.name} returns automatically next time.`,
          } : custom ? {
            ...target, weight: load, cue: "Today only",
            reason: `The plan calls for ${target.weight} ${units}. This workout uses the weight you chose.`,
          } : target;
          const status = [
            bookmark && !done && `${lift.sets.length}/${targets[index]} logged${position.skipped.includes(index) ? " · Skipped" : ""}`,
            !!earlierCount(lift) && `${earlierCount(lift)} earlier kept`,
            mate && `Paired with ${mate.lift.name}`, unavailable && "Check plates",
          ].filter(Boolean).join(" · ");
          return (
            <ExerciseCard key={key} liftKey={lift.key} name={lift.name}
              sets={targets[index]} reps={lift.reps} weight={load} suggestion={suggestion}
              type={lift.type} isResting={false} units={units} isChinups={isChinupsKey(lift.key)}
              paired={paired} index={index} isActive={!!bookmark && !position.review && index === position.index}
              isDone={done} status={status} />
          );
        })}
        {programDay.exercises.filter((_, i) => planSets[i] === 0).map((lift, index) => (
          <ExerciseCard key={lift.key} liftKey={lift.key} name={lift.name} sets={0}
            reps={lift.reps} weight={0} type={lift.type} isResting units={units}
            isChinups={isChinupsKey(lift.key)} index={index + rows.length} />
        ))}

        {/* NUTRITION CARD */}
        {nutritionTargets && Object.values(nutritionTargets).every(Number.isFinite) && (
          <NutritionCard targets={nutritionTargets} />
        )}

        <Pressable style={styles.glanceRow} accessibilityRole="button"
          accessibilityLabel="Open weekly report"
          onPress={() => router.navigate({ pathname: "/(tabs)/progress", params: { section: "Week" } })}>
          <View style={[styles.glanceCell, styles.glanceCellLeft]}>
            <Text style={styles.glanceLabel}>THIS WEEK</Text>
            <Text style={styles.glanceNum}>{report.current.days.size}/{report.goal}</Text>
            <Text style={styles.glanceTrend}>TRAINING DAYS</Text>
          </View>
          <View style={styles.glanceCell}>
            <Text style={styles.glanceLabel}>SETS LOGGED</Text>
            <Text style={styles.glanceNum}>{report.current.sets}</Text>
            <Text style={styles.glanceDelta}>WEEKLY REPORT ›</Text>
          </View>
        </Pressable>
      </ScrollView>

      <View style={styles.startRow}>
        {!currentSession && (
          <Pressable style={styles.prepare} disabled={!canBegin} accessibilityRole="button"
            accessibilityLabel="Prepare workout" onPress={() => setPreparing(true)}>
            <Text style={styles.prepareText}>{preparation.selected ? "EDIT PLAN" : "PREPARE"}</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" disabled={!canBegin}
          style={({ pressed }) => [styles.ctaSlab, (!canBegin || pressed) && styles.ctaPressed]}
          onPress={() => { dismissCelebration(); setPreparing(false); router.push("/workout"); }}>
          <Text style={styles.ctaText}>{currentSession ? "RESUME ▸" : "BEGIN ▸"}</Text>
        </Pressable>
      </View>
      {preparing && !currentSession && preparation.standard && (
        <Preparation key={plan.stamp} cycle={cycleState} initial={plan} standard={preparation.standard}
          weights={weights} factor={layoff.factor} onSave={preparation.save} onClose={() => setPreparing(false)} />
      )}

      {/* PROGRAM INFO MODAL — FORGE STYLE */}
      <Modal
        visible={showProgramInfo}
        transparent
        animationType="fade"
        onRequestClose={() => setShowProgramInfo(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Modal header slab */}
              <Text style={styles.modalTitle}>THE PROGRAM.</Text>
              <View style={styles.hairline} />

              <Text style={styles.modalSectionLabel}>SCHEDULE</Text>
              <Text style={styles.modalSectionBody}>
                5 training days per week: Days 1, 2, 3, 5, and 6. Days 4 and
                7 are rest days.
              </Text>
              <View style={styles.hairline} />

              <Text style={styles.modalSectionLabel}>3-WEEK CYCLES</Text>
              <Text style={styles.modalSectionBody}>
                Volume ascends each week. Week 1 introduces heavier weight at
                low volume, Week 2 adds sets, and Week 3 is peak volume. After
                each cycle, weights increase and the cycle resets.
              </Text>
              <View style={styles.hairline} />

              <Text style={styles.modalSectionLabel}>EXERCISE TYPES</Text>
              <Text style={styles.modalSectionBody}>
                Compounds (red) are the main lifts (3/4/5 sets across weeks).
                Heavy compounds (blue) like squat and deadlift get more
                volume (4/5/6 sets). Accessories (black) are AMRAP sets
                (3/4/5 sets) where you push to failure each set.
              </Text>
              <View style={styles.hairline} />

              <Text style={styles.modalSectionLabel}>DELOAD</Text>
              <Text style={styles.modalSectionBody}>
                Every 6th cycle is a deload that reduces set counts by 2,
                giving your body time to recover before pushing heavier.
              </Text>
              <View style={styles.hairline} />

              <Text style={styles.modalSectionLabel}>PR PROGRESSION</Text>
              <Text style={styles.modalSectionBody}>
                After each cycle, compound weights increase by your set
                increment. If you fail reps on a PR attempt, the weight stays
                the same next cycle until you hit the target.
              </Text>
            </ScrollView>

            <View style={styles.hairline} />
            <Pressable
              onPress={() => setShowProgramInfo(false)}
              style={styles.modalCloseButton}
              accessibilityLabel="Close program info"
              accessibilityRole="button"
            >
              <Text style={styles.modalCloseText}>CLOSE {"▸"}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  centered: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  emptyText: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: 15,
    textAlign: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },

  // ── HERO SLAB ──
  heroSlab: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 20,
    backgroundColor: colors.surface,
    position: "relative",
  },
  heroLeft: {
    maxWidth: "70%",
  },
  heroLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginBottom: 8,
  },
  heroDisplay: {
    fontFamily: fonts.display,
    fontSize: 56,
    color: colors.text,
    lineHeight: 68,
  },
  heroPeriod: {
    color: colors.accent,
  },
  heroMono: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginTop: 8,
  },
  heroRight: {
    position: "absolute",
    right: 16,
    top: 24,
    alignItems: "flex-end",
  },
  heroDayLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.textSecondary,
  },
  heroDayNum: {
    fontFamily: fonts.display,
    fontSize: 132,
    color: colors.text,
    lineHeight: 158,
    opacity: 0.08,
    marginTop: -12,
    marginRight: -4,
  },
  deloadBadge: {
    position: "absolute",
    left: 16,
    bottom: 20,
    backgroundColor: colors.accentGlow,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  deloadText: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.accent,
  },
  infoTap: {
    position: "absolute",
    right: 16,
    bottom: 16,
    width: 28,
    height: 28,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  infoIcon: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textSecondary,
  },

  // ── HAIRLINE ──
  hairline: {
    height: 1,
    backgroundColor: colors.hairline,
  },

  // ── CTA SLAB ──
  plateAlert: { paddingHorizontal: 16, minHeight: 44, justifyContent: "center", backgroundColor: colors.accentGlow },
  alertText: { fontFamily: fonts.medium, fontSize: 14, color: colors.pr },
  startRow: { flexDirection: "row" },
  prepare: { width: "38%", minHeight: 52, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.surfaceElevated, borderTopWidth: 1, borderTopColor: colors.hairlineStrong },
  prepareText: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 14, letterSpacing: 1 },
  ctaSlab: {
    flex: 1,
    backgroundColor: colors.accent,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaPressed: {
    backgroundColor: colors.accentDim,
  },
  ctaText: {
    fontFamily: fonts.display,
    fontSize: 26,
    letterSpacing: 0.06 * 26,
    textTransform: "uppercase",
    color: "#FFFFFF",
  },

  // ── SECONDARY GLANCE ──
  glanceRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  glanceCell: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  glanceCellLeft: {
    borderRightWidth: 1,
    borderRightColor: colors.hairline,
  },
  glanceLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginBottom: 6,
  },
  glanceNum: {
    fontFamily: fonts.display,
    fontSize: 40,
    color: colors.text,
    lineHeight: 48,
  },
  glanceDelta: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.green,
    marginTop: 4,
  },
  glanceTrend: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.accent,
    marginTop: 4,
  },

  // ── PROGRAM INFO MODAL (FORGE STYLE) ──
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: colors.surface,
    width: "100%",
    maxHeight: "80%",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  modalScroll: {
    flexGrow: 0,
  },
  modalScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },
  modalTitle: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 40,
    color: colors.text,
    marginBottom: 16,
  },
  modalSectionLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.textSecondary,
    marginTop: 16,
    marginBottom: 8,
  },
  modalSectionBody: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    lineHeight: 22,
    marginBottom: 12,
  },
  modalCloseButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  modalCloseText: {
    fontFamily: fonts.display,
    fontSize: 18,
    letterSpacing: 0.06 * 18,
    color: colors.accent,
    textTransform: "uppercase",
  },

  // ── Inactivity deload prompt ──
  inactivityBanner: {
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentGlow,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
  },
  inactivityContent: {
    padding: 16,
  },
  inactivityLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    color: colors.accent,
    marginBottom: 6,
  },
  inactivityBody: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  inactivityActions: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  inactivityDismiss: {
    flex: 1,
    paddingVertical: 14,
    alignItems: "center",
    borderRightWidth: 1,
    borderRightColor: colors.hairline,
  },
  inactivityDismissText: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    color: colors.textSecondary,
  },
  inactivityAccept: {
    flex: 2,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: colors.accent,
  },
  inactivityAcceptText: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    color: "#FFFFFF",
  },
});
