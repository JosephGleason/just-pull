import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useGym } from "../hooks/useGym";
import { colors, fonts } from "../theme";
import type { Units } from "../types";
import {
  defaultRack, KG_PLATE_COLORS, LB_PLATE_COLORS, MAX_PAIRS, MAX_PIECE_WEIGHT,
  MAX_SIZES, readWeight, type Rack,
} from "../utils/plates";
import { GymReady, GymSheet, ui } from "./GymSheet";

interface Props {
  units: Units;
  onClose: () => void;
}

export function RackEditor(props: Props) {
  const { status } = useGym();
  if (status === "ready") return <RackForm {...props} />;
  return (
    <GymSheet title="Gym plates" label="EQUIPMENT" onClose={props.onClose}>
      <GymReady />
    </GymSheet>
  );
}

function RackForm({ units, onClose }: Props) {
  const { gym, store } = useGym();
  const rack = gym.racks[units];
  const [bar, setBar] = useState(String(rack.bar));
  const [plates, setPlates] = useState(rack.plates);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const defaults = defaultRack(units);
  const plateColors = units === "kg" ? KG_PLATE_COLORS : LB_PLATE_COLORS;
  const barWeight = readWeight(bar, MAX_PIECE_WEIGHT);
  const customWeight = readWeight(custom, MAX_PIECE_WEIGHT);
  const duplicate = plates.some(p => p.weight === customWeight);
  const full = plates.length >= MAX_SIZES;
  const canAdd = !!customWeight && !duplicate && !full;
  const valid = barWeight && (!custom || canAdd);
  const range = `Enter a weight above 0 up to ${MAX_PIECE_WEIGHT} ${units}, with up to two decimal places.`;

  function change(weight: number, pairs: number) {
    if (busy) return;
    setPlates(current => current.map(p => p.weight === weight ? { weight, pairs } : p));
  }
  function withCustom(): Rack["plates"] {
    if (!canAdd || !customWeight) return plates;
    return [...plates, { weight: customWeight, pairs: 1 }].sort((a, b) => b.weight - a.weight);
  }
  async function save() {
    if (busy || !barWeight || !valid) return;
    setBusy(true);
    try {
      await store.saveRack(units, { bar: barWeight, plates: withCustom() });
      onClose();
    } catch {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <GymSheet title="Gym plates" label={`EQUIPMENT · ${units.toUpperCase()}`} busy={busy} onClose={onClose}
      footer={
        <>
          {error && <Text style={ui.error} accessibilityRole="alert">Couldn’t save. Check your phone’s storage and retry.</Text>}
          <Pressable style={[ui.primary, (!valid || busy) && ui.disabled]} disabled={!valid || busy}
            accessibilityRole="button" onPress={save}>
            <Text style={ui.action}>{busy ? "SAVING…" : "SAVE GYM PLATES"}</Text>
          </Pressable>
        </>
      }>
      <View style={ui.row}>
        <View style={{ flex: 1 }}>
          <Text style={ui.body}>Empty bar</Text>
          <Text style={ui.detail}>Syncs to your account. Each unit has its own rack.</Text>
        </View>
        <TextInput style={[ui.input, styles.number]} accessibilityLabel={`Bar weight in ${units}`}
          keyboardType="decimal-pad" value={bar} onChangeText={setBar} selectTextOnFocus editable={!busy} />
        <Text style={ui.caption}>{units.toUpperCase()}</Text>
      </View>
      {!barWeight && <Text style={ui.error}>{range}</Text>}
      <View>
        <Text style={ui.caption}>AVAILABLE PAIRS</Text>
        <Text style={[ui.detail, { marginTop: 4 }]}>One plate on each side makes a pair. Set missing sizes to zero.</Text>
      </View>
      <View>
        {plates.map(({ weight, pairs }) => {
          const label = `${weight} ${units}`;
          const removable = pairs === 0 && !defaults.plates.some(p => p.weight === weight);
          return (
            <View style={styles.size} key={weight}>
              <View style={[styles.swatch, { backgroundColor: plateColors[weight] ?? "#C899FF" }]} />
              <Text style={[styles.sizeText, !pairs && styles.muted]}>{label}</Text>
              {removable && (
                <Pressable style={styles.remove} accessibilityLabel={`Remove ${label} size`}
                  disabled={busy} accessibilityRole="button"
                  onPress={() => setPlates(plates.filter(p => p.weight !== weight))}>
                  <Text style={ui.link}>REMOVE</Text>
                </Pressable>
              )}
              <Pressable style={[styles.step, pairs === 0 && ui.disabled]} accessibilityRole="button"
                disabled={!pairs || busy} accessibilityLabel={`Remove a ${label} pair`}
                onPress={() => change(weight, pairs - 1)}>
                <Text style={styles.sign}>−</Text>
              </Pressable>
              <Text style={[styles.count, !pairs && styles.muted]}>{pairs || "OFF"}</Text>
              <Pressable style={[styles.step, pairs === MAX_PAIRS && ui.disabled]} accessibilityRole="button"
                disabled={pairs === MAX_PAIRS || busy} accessibilityLabel={`Add a ${label} pair`}
                onPress={() => change(weight, pairs + 1)}>
                <Text style={styles.sign}>+</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {full ? <Text style={ui.detail}>Remove an unused custom size to add another.</Text> : (
        <>
          <View style={ui.row}>
            <TextInput accessibilityLabel="New plate size" keyboardType="decimal-pad" editable={!busy}
              placeholder={`Other size (${units})`} placeholderTextColor={colors.textSecondary}
              value={custom} onChangeText={setCustom} style={[ui.input, { flex: 1, minWidth: 0, width: 0 }]} />
            <Pressable accessibilityRole="button" disabled={!canAdd || busy}
              style={[ui.secondary, !canAdd && ui.disabled]} onPress={() => {
                setPlates(withCustom()); setCustom("");
              }}>
              <Text style={ui.link}>+ ADD PAIR</Text>
            </Pressable>
          </View>
          {!!custom && !canAdd && <Text style={ui.error}>{duplicate ? "Use the + beside that size above." : range}</Text>}
        </>
      )}
      <Pressable accessibilityRole="button" disabled={busy} style={ui.secondary} onPress={() => {
        setBar(String(defaults.bar)); setPlates(defaults.plates); setCustom("");
      }}>
        <Text style={ui.link}>RESTORE STANDARD RACK</Text>
      </Pressable>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  number: { minWidth: 78, maxWidth: 110, textAlign: "center", fontFamily: fonts.monoBold },
  size: { flexDirection: "row", alignItems: "center", borderBottomColor: colors.hairline,
    borderBottomWidth: 1, paddingVertical: 3 },
  sizeText: { flex: 1, marginLeft: 10, fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  swatch: { width: 7, height: 26 },
  step: { width: 46, minHeight: 44, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.hairlineStrong },
  sign: { color: colors.text, fontFamily: fonts.monoBold, fontSize: 20 },
  count: { width: 50, textAlign: "center", fontFamily: fonts.monoBold, fontSize: 16, color: colors.text },
  muted: { color: "#AAA397" },
  remove: { paddingHorizontal: 6, minHeight: 44, justifyContent: "center" },
});
