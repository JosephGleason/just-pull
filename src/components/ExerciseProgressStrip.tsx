import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { scheduledKey, variation } from "../swaps";
import { LiftPair, SessionExercise } from "../types";
import { colors, fonts } from "../theme";

interface ExerciseProgressStripProps {
  exercises: SessionExercise[];
  targets: number[];
  pairs?: LiftPair[];
  currentIndex: number;
  skipped: ReadonlySet<number>;
  onNavigateTo: (index: number) => void;
}

const shortNames: Record<string, string> = {
  "Incline Press": "Incline",
  "Tricep Ext": "Triceps",
  "Calf Raise": "Calves",
  "Rear Delt Fly": "Rear fly",
  "Lat Raise": "Lateral",
};

export function ExerciseProgressStrip({
  exercises,
  targets,
  pairs,
  currentIndex,
  skipped,
  onNavigateTo,
}: ExerciseProgressStripProps) {
  return (
    <View style={styles.container}>
      {exercises.map((ex, index) => {
        const key = scheduledKey(ex);
        const group = pairs?.findIndex(p => p.first === key || p.second === key) ?? -1;
        const selected = index === currentIndex;
        const passed = skipped.has(index);
        const earlier = ex.earlier?.flatMap(movement => movement.sets) ?? [];
        const allSets = [...earlier, ...ex.sets];
        const logged = allSets.length;
        const target = targets[index] + earlier.length;
        const done = target > 0 && logged >= target;
        return (
          <TouchableOpacity
            key={key}
            style={[styles.tab, selected && styles.selected]}
            disabled={selected}
            onPress={() => onNavigateTo(index)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${ex.name}, ${logged} of ${target} sets logged${done ? ", complete" : passed ? ", skipped" : ""}`}
            accessibilityState={{ selected, disabled: selected }}
          >
            <Text
              style={[styles.name, selected && styles.dark]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {(variation(ex)?.short ?? shortNames[ex.name] ?? ex.name).toUpperCase()}
            </Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.count, done && styles.done, selected && styles.dark]}>
              {group >= 0 ? `${String.fromCharCode(65 + group)} ` : ""}
              {passed && !done ? "SKIP" : `${done ? "✓ " : ""}${logged}/${target}`}
            </Text>
            <View style={styles.segments}>
              {Array.from({ length: target }, (_, i) => (
                <View
                  key={i}
                  style={[
                    styles.segment,
                    selected && styles.unfilled,
                    i < logged && (selected ? styles.recorded : styles.filled),
                    allSets[i]?.failed && styles.missed,
                  ]}
                />
              ))}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", backgroundColor: colors.hairline, gap: 1, paddingVertical: 1 },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    paddingVertical: 6,
    paddingHorizontal: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.text },
  name: { color: colors.textSecondary, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.5 },
  count: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 20 },
  done: { color: colors.green },
  segments: { flexDirection: "row", gap: 2, width: "80%", marginTop: 3 },
  segment: { flex: 1, height: 3, backgroundColor: colors.hairlineStrong },
  unfilled: { backgroundColor: "#CDC9C2" },
  recorded: { backgroundColor: colors.accent },
  filled: { backgroundColor: colors.text },
  missed: { backgroundColor: colors.red },
  dark: { color: colors.textInverse },
});
