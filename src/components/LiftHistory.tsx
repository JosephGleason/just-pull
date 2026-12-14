import React, { useState } from "react";
import { View, Text, Modal, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LiftProgressLink } from "./LiftInsights";
import { pairedLift, setLabel } from "../setEntry";
import type { ExerciseLog, Units } from "../types";
import type { PreviousLift } from "../workoutProgress";
import { colors, fonts } from "../theme";

interface Props {
  exercise: ExerciseLog;
  previous: PreviousLift[];
  units: Units;
  short: boolean;
}

function shortDate(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Keep the last matching set beside the plan. History is strictly read-only.
export function LiftHistory({ exercise, previous, units, short }: Props) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const index = exercise.sets.length;
  const latest = previous[0];
  const last = latest?.sets[index];
  const pairs = pairedLift(exercise);
  if (!latest && index === 0) return null;
  const sessions = index > 0 ? [{ date: "", sets: exercise.sets }, ...previous] : previous;
  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`View ${exercise.name} set history${last ? `, last ${last.weight} ${units} for ${last.reps} reps${last.failed ? ", failed" : ""}` : ""}`}
      >
        {!short && (
          <Text style={styles.last} numberOfLines={1} adjustsFontSizeToFit>
            {last ? (
              <>
                LAST · {setLabel(exercise, last.weight, units, last.reps)}
                {last.failed && <Text style={styles.failed}> · FAILED</Text>}
              </>
            ) : latest ? (
              "NO PRIOR SET"
            ) : (
              "TODAY’S SETS"
            )}
          </Text>
        )}
        <Text style={[styles.link, styles.triggerText]} numberOfLines={1} adjustsFontSizeToFit>HISTORY ›</Text>
      </TouchableOpacity>
      {open && (
        <Modal animationType="fade" transparent onRequestClose={() => setOpen(false)}>
          <View style={[styles.overlay, { paddingTop: insets.top + 16 }]}>
            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={() => setOpen(false)}
              accessible={false}
            />
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
              <View style={styles.header}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.eyebrow}>SET HISTORY · {exercise.reps} REPS{pairs ? " · PER HAND" : ""}</Text>
                  <Text style={styles.heading}>{exercise.name.toUpperCase()}</Text>
                </View>
                <TouchableOpacity
                  style={styles.close}
                  onPress={() => setOpen(false)}
                  accessibilityLabel="Close set history"
                  accessibilityRole="button"
                >
                  <Text style={styles.link}>CLOSE</Text>
                </TouchableOpacity>
              </View>
              <ScrollView>
                <LiftProgressLink liftKey={exercise.key} name={exercise.name} reps={exercise.reps} />
                {sessions.map((session, i) => (
                  <View key={i} style={styles.group}>
                    <Text style={styles.date}>
                      {session.date ? shortDate(session.date).toUpperCase() : "THIS WORKOUT"}
                    </Text>
                    <View style={styles.sets}>
                      {session.sets.map((set, j) => (
                        <View
                          key={j}
                          style={[styles.tile, session === latest && index === j && styles.match]}
                        >
                          <Text style={styles.eyebrow}>SET {j + 1}</Text>
                          <Text style={[styles.value, set.failed && styles.failed]}>
                            {setLabel(exercise, set.weight, units, set.reps)}
                          </Text>
                          {set.failed && (
                            <Text style={[styles.eyebrow, styles.failed]}>FAILED</Text>
                          )}
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  triggerText: { flexShrink: 1 },
  trigger: {
    flex: 1, minWidth: 78,
    minHeight: 44,
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  last: { flex: 1, color: colors.text, fontFamily: fonts.mono, fontSize: 12 },
  link: { color: colors.accentHot, fontFamily: fonts.monoBold, letterSpacing: 0.8, fontSize: 12 },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    maxHeight: "90%",
    padding: 18,
    borderTopColor: colors.hairlineStrong,
    borderTopWidth: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  heading: { color: colors.text, fontFamily: fonts.display, fontSize: 32, marginTop: 3 },
  close: { minHeight: 44, minWidth: 60, alignItems: "flex-end", justifyContent: "center" },
  group: { paddingTop: 10, paddingBottom: 14 },
  date: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 1,
    color: colors.text,
    marginBottom: 8,
  },
  sets: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  tile: {
    flexGrow: 1,
    minWidth: 104,
    backgroundColor: colors.surfaceElevated,
    padding: 8,
    borderTopWidth: 2,
    borderTopColor: colors.hairlineStrong,
  },
  match: { borderTopColor: colors.accent, backgroundColor: colors.accentGlow },
  eyebrow: { color: "#B9B4AA", fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1 },
  value: { color: colors.text, fontFamily: fonts.bold, fontSize: 14, marginVertical: 3 },
  failed: { color: "#FF7165" },
});
