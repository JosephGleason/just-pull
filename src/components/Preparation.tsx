import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { moveSlot, pairing, plannedSession, usesBarbell, type DayPlan, type PlanSlot } from "../dayPlan";
import { usePlates } from "../hooks/useGym";
import { useLoadFit, useMeasures } from "../hooks/useMeasures";
import { setLabel } from "../setEntry";
import { scheduledName } from "../swaps";
import { getTargetWeight } from "../targets";
import { colors, fonts } from "../theme";
import type { CycleStateInput, ExerciseWeightInput } from "../types";
import { formatPlatesPerSide } from "../utils/plates";
import { planWarmups } from "../warmups";
import { getSetTargets } from "../workoutProgress";
import { GuideButton } from "./ExerciseGuide";
import { GymReady, GymSheet, ui } from "./GymSheet";
import { PairEditor } from "./PairEditor";
import { SwapExercise } from "./SwapExercise";

interface Props {
  initial: DayPlan;
  standard: DayPlan;
  cycle: CycleStateInput;
  weights: Record<string, ExerciseWeightInput>;
  factor: number;
  onSave: (plan?: DayPlan) => Promise<void>;
  onClose: () => void;
}

export function Preparation({ initial, standard, cycle, weights, factor, onSave, onClose }: Props) {
  const [plan, setPlan] = useState(initial);
  const [preview, setPreview] = useState<string>();
  const [showPairs, setShowPairs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const scrollPosition = useRef(0);
  const { base, units, display, store, slot } = useMeasures();
  const { rack, calculate } = usePlates(units);
  const fit = useLoadFit();
  const session = plannedSession(cycle, base, plan)!;
  const targets = getSetTargets(session, cycle.is_deload);

  function replace(value: PlanSlot) {
    setPlan({ ...plan, slots: plan.slots.map(item => item.key === value.key ? value : item) });
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await onSave(JSON.stringify(plan) === JSON.stringify(standard) ? undefined : plan);
      onClose();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  if (showPairs) return (
    <PairEditor session={session} targets={targets} onClose={() => setShowPairs(false)}
      onSave={pairs => { setPlan({ ...plan, pairs }); return true; }} />
  );

  return (
    <GymSheet label="Prepare workout" title={`Day ${session.day} · Today only`} busy={busy}
      onClose={onClose} scrollPosition={scrollPosition} footer={(
        <>
          {error && <Text style={ui.error}>Couldn’t save. Try again or reopen Today to check your plan.</Text>}
          <View style={ui.row}>
            <Pressable disabled={busy} style={styles.reset} accessibilityRole="button"
              accessibilityLabel="Reset to regular plan" onPress={() => { setPlan(standard); setPreview(undefined); }}>
              <Text style={ui.link}>RESET</Text>
            </Pressable>
            <Pressable disabled={busy} style={[ui.primary, styles.grow]} accessibilityRole="button" onPress={save}>
              <Text style={ui.action}>{busy ? "SAVING…" : "SAVE FOR TODAY"}</Text>
            </Pressable>
          </View>
        </>
      )}>
      <Text style={ui.detail}>Change the order or equipment for this workout on this phone. The clock starts when you tap Begin.</Text>
      <Pressable style={ui.secondary} accessibilityRole="button" onPress={() => setShowPairs(true)}>
        <Text style={ui.link}>{plan.pairs.length ? `EDIT SUPERSETS (${plan.pairs.length}) ›` : "PAIR EXERCISES · SUPERSETS ›"}</Text>
      </Pressable>
      <GymReady>
        {plan.slots.map(({ key, load, swap }, index) => {
          const lift = session.exercises[index];
          const name = lift.name;
          const target = getTargetWeight(key, weights, cycle, factor, fit);
          const weight = display(load ?? target);
          const plates = usesBarbell(lift) && weight ? calculate(weight) : null;
          const pair = pairing(plan.pairs, key);
          const warm = plates && preview === key ? planWarmups(weight, lift.reps, units, rack.bar, calculate) : null;
          return (
            <View key={key} style={styles.item}>
              <View style={ui.row}>
                <View style={styles.grow}>
                  <Text style={ui.caption}>{String(index + 1).padStart(2, "0")} · {targets[index]} SETS{pair ? ` · PAIR ${String.fromCharCode(65 + plan.pairs.indexOf(pair))}` : ""}</Text>
                  <Text style={styles.title}>{name}</Text>
                  {!!swap && <Text style={ui.detail}>For {scheduledName(lift)}</Text>}
                  <Text style={ui.detail}>{setLabel(lift, weight, units, lift.reps)}{lift.type === "black" ? "+" : ""}</Text>
                </View>
                {([-1, 1] as const).map(step => {
                  const disabled = !plan.slots[index + step];
                  return (
                    <Pressable key={step} accessibilityLabel={`Move ${name} ${step < 0 ? "up" : "down"}`}
                      accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
                      style={[styles.move, disabled && ui.disabled]} onPress={() => setPlan(moveSlot(plan, key, step))}>
                      <Text style={styles.arrow}>{step < 0 ? "↑" : "↓"}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {plates && !plates.available && (
                <>
                  <Text style={ui.error}>Your rack can’t make {weight} {units}. Use a nearby weight for today or swap.</Text>
                  <View style={[ui.row, styles.wrap]}>
                    {[plates.lower, plates.higher].map(value => value != null && (
                      <Pressable key={value} style={[ui.secondary, styles.grow]} accessibilityRole="button"
                        accessibilityLabel={`Use ${value} ${units} for ${lift.name}`}
                        onPress={() => replace({ key, load: store(value, target) })}>
                        <Text style={ui.link}>{value} {units}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
              {load != null && !swap && (
                <Pressable style={styles.reset} accessibilityRole="button" onPress={() => replace({ key })}>
                  <Text style={ui.link}>RESTORE {display(target)} {units.toUpperCase()}</Text>
                </Pressable>
              )}
              <View style={styles.tools}>
                <GuideButton liftKey={lift.key} name={name} context="preparation" />
                <SwapExercise exercise={slot(lift)} totalSets={targets[index]} units={units} onSwap={choice => {
                  if (choice.key === key) replace({ key });
                  else if (choice.weight) replace({ key, swap: choice.key, load: store(choice.weight) });
                  else return false;
                  setPreview(undefined);
                  return true;
                }} />
                {!!plates && (
                  <Pressable style={styles.reset} accessibilityLabel={`Preview warm-up for ${name}`}
                    accessibilityRole="button" accessibilityState={{ expanded: preview === key }}
                    onPress={() => setPreview(preview === key ? undefined : key)}>
                    <Text style={ui.link}>WARM-UP {preview === key ? "−" : "+"}</Text>
                  </Pressable>
                )}
              </View>
              {!!plates && preview === key && (
                <View style={styles.warm}>
                  <Text style={ui.caption}>PREVIEW · {rack.bar} {units.toUpperCase()} BAR</Text>
                  {warm ? warm.steps.map((step, i) => (
                    <View key={i} style={styles.step}>
                      <Text style={ui.body}>{step.weight} {units} × {step.reps}{i === warm.total ? " · Work set" : ""}</Text>
                      <Text style={ui.detail}>{!step.available ? "Unavailable" : step.plates.length
                        ? `${formatPlatesPerSide(step.plates)} ${units} per side` : "Empty bar"}</Text>
                    </View>
                  )) : <Text style={ui.detail}>No extra warm-up sets suggested for this weight.</Text>}
                </View>
              )}
            </View>
          );
        })}
      </GymReady>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  item: { gap: 8, borderTopWidth: 1, borderTopColor: colors.hairlineStrong, paddingTop: 12 },
  grow: { flex: 1 },
  title: { fontFamily: fonts.semiBold, fontSize: 18, color: colors.text },
  move: { ...ui.secondary, minWidth: 46, minHeight: 46 },
  arrow: { fontSize: 24, color: colors.accentHot },
  reset: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  wrap: { flexWrap: "wrap" },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  warm: { gap: 6, padding: 12, backgroundColor: colors.surfaceElevated },
  step: { borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: 5 },
});
