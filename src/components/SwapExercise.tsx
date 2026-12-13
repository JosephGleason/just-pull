import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useDisplayHistory } from "../hooks/useMeasures";
import { alternatives, earlierCount, scheduledKey, scheduledName, type SwapChoice, type Variation } from "../swaps";
import { colors, fonts } from "../theme";
import type { SessionExercise, Units } from "../types";
import { lastPerformances } from "../workoutProgress";
import { eachWeight } from "../setEntry";
import { GuideSheet } from "./ExerciseGuide";
import { guideKey } from "../guides/catalog";
import { PairMode, useLoadInput } from "./SetEntry";
import { GymSheet, ui } from "./GymSheet";

interface SwapProps {
  exercise: SessionExercise;
  totalSets: number;
  units: Units;
  onSwap: (choice: SwapChoice) => boolean;
}

export function SwapExercise(props: SwapProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Swap ${props.exercise.name} for today`}
        style={styles.trigger} onPress={() => setOpen(true)}>
        <Text style={styles.link}>SWAP</Text>
      </Pressable>
      {open && <SwapSheet {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function SwapSheet({ exercise, totalSets, units, onSwap, onClose }: SwapProps & { onClose: () => void }) {
  const history = useDisplayHistory();
  const [option, setOption] = useState<Variation | null>(null);
  const load = useLoadInput();
  const [preview, setPreview] = useState(false);
  const id = option ? guideKey(option.key) : undefined;
  const [stale, setStale] = useState(false);
  const scheduled = scheduledName(exercise);
  const remaining = totalSets - exercise.sets.length;
  const logged = earlierCount(exercise) + exercise.sets.length;
  const prior = option && lastPerformances(history, option.key)[0]?.sets.find(s => !s.failed && s.reps > 0);
  const weight = load.total;

  function choose(choice: SwapChoice) {
    if (onSwap(choice)) onClose();
    else setStale(true);
  }

  if (preview && id) return <GuideSheet id={id} onClose={() => setPreview(false)} />;
  return (
    <GymSheet label="THIS WORKOUT ONLY" title={option?.name ?? `Swap ${exercise.name}`} onClose={onClose}
      onBack={option ? () => setOption(null) : undefined}
      footer={option && (
        <Pressable accessibilityRole="button" disabled={!weight} accessibilityState={{ disabled: !weight }}
          style={[ui.primary, !weight && ui.disabled]} onPress={() => weight && choose({ key: option.key, weight })}>
          <Text style={ui.action}>USE FOR TODAY</Text>
        </Pressable>
      )}>
      {option ? (
        <>
          <Text style={ui.body}>{remaining} {remaining === 1 ? "set" : "sets"} left × {exercise.reps}{exercise.type === "black" ? "+" : ""} reps</Text>
          {(prior || option.equipment !== "Dumbbells") && (
            <Text style={ui.detail}>
              {prior ? `Last time · ${prior.weight} ${units}${option.equipment === "Dumbbells" ? " total" : ""} × ${prior.reps}.`
                : `Choose a starting weight for ${option.name}.`}
            </Text>
          )}
          {option.equipment === "Dumbbells" && <PairMode load={load} units={units} />}
          <View style={ui.row}>
            <TextInput value={load.text} keyboardType="decimal-pad" selectTextOnFocus={!!prior}
              placeholder={load.each ? "One dumbbell" : "Weight"} maxLength={10}
              placeholderTextColor={colors.textSecondary} style={[ui.input, styles.field]}
              onChangeText={load.setText} accessibilityLabel={`Starting weight for ${option.name}`} />
            <Text style={ui.caption}>{units.toUpperCase()}{load.each ? " EACH" : option.equipment === "Dumbbells" ? " TOTAL" : ""}</Text>
          </View>
          {!!load.text && !weight && <Text style={ui.error}>Use a weight above zero up to {load.maximum / (load.each ? 2 : 1)} {units}, with up to two decimal places.</Text>}
          <Pressable onPress={() => setPreview(true)} accessibilityRole="button" style={ui.secondary}>
            <Text style={ui.link}>PREVIEW EXERCISE GUIDE ›</Text>
          </Pressable>
          <Pressable style={ui.secondary} accessibilityRole="button" onPress={() => {
            setOption(null);
          }}>
            <Text style={ui.link}>BACK TO OPTIONS</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={ui.body}>
            {logged > 0 ? `Keep ${logged} logged ${logged === 1 ? "set" : "sets"}. ${remaining} left today.`
              : `Keep ${remaining} × ${exercise.reps}${exercise.type === "black" ? "+" : ""} today.`}
          </Text>
          <Text style={ui.detail}>
            Each lift keeps its own history and records. {scheduled} returns automatically next time.
          </Text>
          {alternatives(exercise).filter(item => item.key !== exercise.key).map(item => {
            const previous = exercise.earlier?.find(row => row.key === item.key);
            const last = lastPerformances(history, item.key)[0]?.sets.find(s => !s.failed && s.reps > 0);
            return (
              <Pressable key={item.key} style={styles.option} accessibilityRole="button"
                accessibilityLabel={`Choose ${item.name}`} onPress={() => {
                  if (previous) choose({ key: item.key });
                  else {
                    load.begin(last?.weight, item.equipment === "Dumbbells");
                    setOption(item);
                  }
                }}>
                <View style={{ flex: 1 }}>
                  <Text style={ui.body}>{item.name}</Text>
                  <Text style={styles.meta}>
                    {previous ? `Resume · ${previous.sets.length} logged today`
                      : last ? item.equipment === "Dumbbells"
                        ? `Last · ${eachWeight(last.weight)} ${units} each × ${last.reps}`
                        : `Last · ${last.weight} ${units} × ${last.reps}`
                        : `${item.equipment} · Set starting weight`}
                  </Text>
                </View>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
            );
          })}
          {!!exercise.replaces && (
            <Pressable accessibilityRole="button" style={ui.secondary}
              onPress={() => choose({ key: scheduledKey(exercise) })}>
              <Text style={ui.link}>RETURN TO {scheduled.toUpperCase()}</Text>
            </Pressable>
          )}
        </>
      )}
      {stale && <Text style={ui.error}>This lift changed. Close and reopen Swap to see your latest sets.</Text>}
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  trigger: { minWidth: 58, minHeight: 44, marginLeft: 6, alignItems: "center", justifyContent: "center",
    borderColor: colors.hairlineStrong, borderWidth: 1 },
  link: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.5 },
  field: { minWidth: 0, width: 0, flex: 1, fontFamily: fonts.monoBold, fontSize: 22 },
  option: { backgroundColor: colors.surfaceElevated, padding: 14, flexDirection: "row", alignItems: "center", gap: 10,
    borderLeftWidth: 2, borderLeftColor: colors.accent },
  meta: { color: "#B9B4AA", fontFamily: fonts.medium, fontSize: 14, marginTop: 4 },
  arrow: { color: colors.accentHot, fontSize: 26 },
});
