import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTrainingCycle, useExerciseWeights } from "../hooks/useTrainingPlan";
import { useSelector } from "@legendapp/state/react";
import { useToday, useWorkoutHistory } from "../hooks/useWorkoutHistory";
import { computeLayoffReturn } from "../layoffReturn";
import { useLoadFit, useMeasures } from "../hooks/useMeasures";
import { increments$ } from "../lib/store";
import { upcomingTargets } from "../targets";
import { colors, fonts, forgeStyles } from "../theme";
import type { IncrementInput } from "../types";
import { toDate } from "../utils/date";

export function NextTargets() {
  const cycle = useTrainingCycle();
  const { base, units } = useMeasures();
  const fit = useLoadFit();
  const weights = useExerciseWeights();
  const increments = useSelector(() => ({ ...increments$.get() })) as Record<string, IncrementInput>;
  const history = useWorkoutHistory();
  const today = useToday();
  const { factor } = computeLayoffReturn(history.map(w => w.date), toDate(today));
  if (!cycle) return <Text style={styles.intro}>Set up your program to see targets.</Text>;
  const days = upcomingTargets({ cycle, base, units, weights, history, factor, fit }, increments);
  return (
    <View>
      <View style={forgeStyles.headerSlab}>
        <Text style={forgeStyles.fLabel}>PROGRESS · NEXT FIVE WORKOUTS</Text>
        <Text style={forgeStyles.fDisplay}>
          TARGETS<Text style={forgeStyles.accentDot}>.</Text>
        </Text>
        <Text style={styles.intro}>
          Each lift appears the next time it’s due. Targets update as you log workouts.
          {factor < 1 ? " These weights use today’s return plan." : ""}
        </Text>
      </View>
      {days.map(({ cycle: day, lifts }) => (
        <View key={day.next_day}>
          <View style={styles.day}>
            <Text style={styles.dayLabel}>DAY {day.next_day}</Text>
            <Text style={styles.cycle}>CYCLE {day.cycle_number} · WK {day.week_number}</Text>
          </View>
          {lifts.map(({ exercise, weight, sets, reason }) => (
            <View style={styles.lift} key={exercise.key}>
              <View style={styles.line}>
                <Text style={styles.name}>{exercise.name}</Text>
                <Text style={styles.value}>
                  {weight == null ? "—" : `${exercise.key.startsWith("chinups") ? "+" : ""}${weight} ${units}`}
                  {" · "}{sets}×{exercise.reps}{exercise.type === "black" ? "+" : ""}
                </Text>
              </View>
              <Text style={styles.reason}>{reason}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { fontFamily: fonts.regular, color: colors.text, fontSize: 15, lineHeight: 21, marginTop: 8 },
  day: { flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: colors.surfaceElevated, paddingHorizontal: 16, minHeight: 42 },
  dayLabel: { color: colors.accentHot, fontFamily: fonts.monoBold, letterSpacing: 1, fontSize: 13 },
  cycle: { color: colors.textSecondary, fontFamily: fonts.mono, fontSize: 11 },
  lift: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.hairline },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  name: { color: colors.text, fontFamily: fonts.semiBold, fontSize: 18 },
  value: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 14 },
  reason: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, marginTop: 4 },
});
