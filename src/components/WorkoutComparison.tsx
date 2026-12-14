import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMeasures } from "../hooks/useMeasures";
import { useWorkoutHistory } from "../hooks/useWorkoutHistory";
import { colors, fonts } from "../theme";
import type { WorkoutLogInput } from "../types";
import { durationLabel } from "../utils/date";
import { comparison } from "../workoutStats";
import { GymSheet, ui } from "./GymSheet";

function dateLabel(row: WorkoutLogInput) {
  return new Date(row.date + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

export function WorkoutReportButton({ workout }: { workout: WorkoutLogInput }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="View workout report"
        onPress={() => setOpen(true)} style={styles.link}>
        <Text style={ui.link}>WORKOUT REPORT ›</Text>
      </Pressable>
      {open && <WorkoutReport workout={workout} onClose={() => setOpen(false)} />}
    </>
  );
}

function WorkoutReport({ workout, onClose }: { workout: WorkoutLogInput; onClose: () => void }) {
  const rows = useWorkoutHistory();
  const { display, units } = useMeasures();
  const { current, prior, previous } = comparison(rows, workout);
  const delta = previous && display(current.volume - previous.volume);
  const weight = (value: number) => display(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const stats = [
    [`Volume (${units})`, previous && weight(previous.volume), weight(current.volume)],
    ["Duration", previous && durationLabel(previous.seconds), durationLabel(current.seconds)],
    ["Records", previous?.records, current.records],
    ["Sets logged", previous && `${previous.logged}/${previous.total}`, `${current.logged}/${current.total}`],
  ];
  return (
    <GymSheet label="Workout report" title={`Day ${workout.day} · ${dateLabel(workout)}`} onClose={onClose}>
      <Text style={ui.caption}>CYCLE {workout.cycle} · WEEK {workout.week}{workout.cycle % 6 === 0 ? " · DELOAD" : ""}</Text>
      {!!prior && <Text style={ui.body}>Compared with {dateLabel(prior)} · Cycle {prior.cycle}, week {prior.week}</Text>}
      <View>
        <View style={styles.row}>
          <Text style={[ui.caption, styles.metric]}>WORKOUT</Text>
          {previous && <Text style={[ui.caption, styles.col]}>PRIOR</Text>}
          <Text style={[ui.caption, styles.col]}>THIS ONE</Text>
        </View>
        {stats.map(([label, before, after]) => (
          <View key={label} style={styles.row}>
            <Text style={[ui.detail, styles.metric]}>{label}</Text>
            {previous && <Text style={[styles.value, styles.col]}>{before}</Text>}
            <Text style={[styles.value, styles.col, styles.recent]}>{after}</Text>
          </View>
        ))}
      </View>
      {delta != null && <Text style={ui.body}>{!delta ? "Same volume" :
        `${Math.abs(delta).toLocaleString("en-US")} ${units} ${delta > 0 ? "more" : "less"} volume`}</Text>}
      {!current.complete && <Text style={ui.detail}>Saved with {current.logged} of {current.total} planned sets. Only logged reps contribute to volume.</Text>}
      {previous && (previous.total !== current.total || previous.logged !== current.logged) && (
        <Text style={ui.error}>The set counts differ. That can change total volume and workout time.</Text>
      )}
      <Text style={ui.detail}>{prior
        ? "Same training day, movements and rep targets. The comparison favors matching set counts."
        : "No earlier match for this training day, movements and rep targets. This workout is a starting point."}</Text>
      <Text style={ui.detail}>Volume adds weight × reps for each set. Each lift with a record counts once. Duration includes rests.{current.seconds == null || previous?.seconds === null ? " A dash means timing wasn’t recorded." : ""}</Text>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  row: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 42, paddingVertical: 7,
    borderBottomWidth: 1, borderBottomColor: colors.hairline },
  metric: { flex: 1.18 },
  col: { flex: 1, textAlign: "right" },
  value: { color: colors.text, fontSize: 15, fontFamily: fonts.medium },
  recent: { color: colors.accentHot, fontFamily: fonts.semiBold },
});
