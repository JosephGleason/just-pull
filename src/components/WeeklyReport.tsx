import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSelector } from "@legendapp/state/react";
import { useToday, useWorkoutHistory } from "../hooks/useWorkoutHistory";
import { profile$ } from "../lib/store";
import { colors, fonts, forgeStyles } from "../theme";
import { weeklyReport } from "../weeklyReport";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const signed = (n: number) => (n > 0 ? "+" : "") + number(n);

function dateLabel(key: string, year: boolean) {
  return new Date(key + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}),
  });
}

export function WeeklyReport() {
  const history = useWorkoutHistory();
  const today = useToday();
  const units = useSelector(profile$.units) ?? "lb";
  const [offset, setOffset] = useState(0);
  const report = useMemo(() => weeklyReport(history, today, offset), [history, today, offset]);
  const { current, previous, start, end, priorStart, priorThrough, strength } = report;
  const data = current.sessions > 0;
  const compare = data && previous.sessions > 0;
  const matched = strength.filter(s => s.delta !== null);
  const up = matched.filter(s => s.delta! > 0).length;
  const year = start.slice(0, 4) !== end.slice(0, 4);
  const dayDelta = current.days.size - previous.days.size;
  const range = dateLabel(start, year) + " – " + dateLabel(end, true);

  return (
    <View>
      <View style={styles.weekSwitch}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week"
          disabled={!report.canGoBack} accessibilityState={{ disabled: !report.canGoBack }}
          onPress={() => setOffset(value => value + 1)} style={styles.arrow}>
          <Text style={[styles.arrowText, !report.canGoBack && styles.disabled]}>‹</Text>
        </Pressable>
        <Text style={styles.range}>{range}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week"
          disabled={!offset} accessibilityState={{ disabled: !offset }}
          onPress={() => setOffset(value => Math.max(0, value - 1))} style={styles.arrow}>
          <Text style={[styles.arrowText, !offset && styles.disabled]}>›</Text>
        </Pressable>
      </View>
      {offset > 0 && (
        <Pressable style={styles.reset} accessibilityRole="button" onPress={() => setOffset(0)}>
          <Text style={styles.resetText}>BACK TO THIS WEEK</Text>
        </Pressable>
      )}

      <View style={styles.block}>
        <Text style={forgeStyles.fLabel}>{offset ? "TRAINING DAYS" : "THIS WEEK · TRAINING DAYS"}</Text>
        <View style={styles.headline}>
          <Text style={styles.figure}>{current.days.size}<Text style={styles.outOf}> / {report.goal}</Text></Text>
          <View style={styles.side}>
            <Text style={styles.sessionCount}>
              {current.sessions} workout{current.sessions === 1 ? "" : "s"}
            </Text>
            {compare && <Text style={styles.detail}>
              {dayDelta === 0 ? "Same number of days" : `${signed(dayDelta)} day${Math.abs(dayDelta) === 1 ? "" : "s"}`}
            </Text>}
          </View>
        </View>
        <View style={styles.weekdays}>
          {report.days.map(({ date, trained, future }, i) => (
            <View style={styles.day} key={date} accessible
              accessibilityLabel={`${weekdays[i]}, ${trained ? "trained" : future ? "upcoming" : "no workout"}`}>
              <View style={[styles.mark, trained && styles.trained, future && styles.future]} />
              <Text style={[styles.dayName, trained && styles.dayHit]}>{weekdays[i]}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.caption}>
          {!data ? (offset ? "No workouts logged this week." : "Save a workout to see your weekly totals.")
            : !compare ? "No workouts in the same period last week. This is your baseline."
            : priorStart === priorThrough ? `Compared with ${dateLabel(priorStart, false)}.`
            : `Compared with ${dateLabel(priorStart, false)} – ${dateLabel(priorThrough, false)}.`}
        </Text>
      </View>

      {data && <>
        <View style={styles.block}>
          <Text style={forgeStyles.fLabel}>VOLUME · {String(units).toUpperCase()} LIFTED</Text>
          <View style={styles.headline}>
            <Text style={styles.volume} adjustsFontSizeToFit numberOfLines={1}>{number(current.volume)}</Text>
            {compare && <View style={styles.side}>
              <Text style={styles.delta}>{signed(current.volume - previous.volume)} {units}</Text>
              <Text style={styles.detail}>vs {number(previous.volume)} {units}</Text>
            </View>}
          </View>
          <View style={styles.totals}>
            {([["SETS", current.sets], ["REPS", current.reps], ["RECORDS", current.records]] as const)
              .map(([label, value]) => (
                <View key={label} style={styles.total}>
                  <Text style={styles.smallLabel}>{label}</Text>
                  <Text style={styles.amount}>{number(value)}</Text>
                </View>
              ))}
          </View>
          <Text style={styles.caption}>
            Weight × reps logged, including reps on missed sets. Chinups count added weight only.
          </Text>
        </View>

        <View style={styles.block}>
          <Text style={forgeStyles.fLabel}>STRENGTH · BEST SETS</Text>
          <Text style={styles.subhead}>
            {!strength.length ? "No qualifying sets yet"
              : !matched.length ? "First comparison pending"
              : matched.length === 1
                ? (up ? "One lift up" : matched[0].delta === 0 ? "One lift held steady" : "One lift down")
                : `${up} of ${matched.length} matched lifts up`}
          </Text>
          <Text style={styles.detail}>Heaviest successful set for each main lift at its target reps. A dash means there’s no matching set last week.</Text>
          {strength.map(lift => (
            <View style={styles.row} key={lift.key}>
              <Text style={styles.name}>{lift.name} ×{lift.reps}</Text>
              <Text style={styles.value}>{lift.key.startsWith("chinups") ? "+" : ""}{number(lift.weight)} {units}</Text>
              <Text style={[styles.change, (lift.delta ?? 0) > 0 && styles.positive]}>
                {lift.delta === null ? "—" : lift.delta === 0 ? "Same" : signed(lift.delta)}
              </Text>
            </View>
          ))}
        </View>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  weekSwitch: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderColor: colors.hairline },
  arrow: { width: 52, minHeight: 54, alignItems: "center", justifyContent: "center" },
  arrowText: { color: colors.accentHot, fontFamily: fonts.medium, fontSize: 34 },
  disabled: { color: colors.textTertiary },
  range: { flex: 1, color: colors.text, fontFamily: fonts.monoMedium, fontSize: 14, textAlign: "center" },
  reset: { alignItems: "center", justifyContent: "center", minHeight: 44, backgroundColor: colors.surface },
  resetText: { fontFamily: fonts.monoBold, color: colors.accentHot, fontSize: 12, letterSpacing: 1 },
  block: { paddingHorizontal: 18, paddingVertical: 20, borderBottomWidth: 1, borderColor: colors.hairline },
  headline: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 2 },
  figure: { color: colors.text, fontFamily: fonts.display, fontSize: 50 },
  outOf: { color: colors.textSecondary, fontSize: 34 },
  side: { alignItems: "flex-end" },
  sessionCount: { fontSize: 19, color: colors.text, fontFamily: fonts.semiBold },
  weekdays: { flexDirection: "row", gap: 5, marginTop: 8 },
  day: { flex: 1 },
  mark: { height: 7, backgroundColor: colors.hairlineStrong },
  trained: { backgroundColor: colors.accent },
  future: { backgroundColor: colors.surfaceElevated },
  dayName: { fontFamily: fonts.mono, fontSize: 11, color: colors.textSecondary, textAlign: "center", marginTop: 6 },
  dayHit: { color: colors.text },
  caption: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginTop: 12 },
  volume: { fontFamily: fonts.display, color: colors.text, fontSize: 44, flexShrink: 1 },
  delta: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.text },
  detail: { fontFamily: fonts.regular, color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  totals: { flexDirection: "row", marginTop: 14 },
  total: { flex: 1, borderLeftWidth: 1, borderColor: colors.hairlineStrong, paddingLeft: 12 },
  smallLabel: { fontFamily: fonts.monoMedium, fontSize: 11, letterSpacing: 1, color: colors.textSecondary },
  amount: { fontFamily: fonts.display, fontSize: 24, color: colors.text, marginTop: 2 },
  subhead: { fontFamily: fonts.semiBold, fontSize: 22, color: colors.text, marginVertical: 6 },
  row: { flexDirection: "row", gap: 8, alignItems: "center", minHeight: 50, paddingVertical: 8,
    borderBottomWidth: 1, borderColor: colors.hairline },
  name: { fontFamily: fonts.medium, color: colors.text, fontSize: 16, flex: 1 },
  value: { fontFamily: fonts.monoMedium, color: colors.text, fontSize: 14 },
  change: { fontFamily: fonts.monoBold, color: colors.textSecondary, fontSize: 14, textAlign: "right", minWidth: 58 },
  positive: { color: colors.green },
});
