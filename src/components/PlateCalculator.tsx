import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { usePlates } from "../hooks/useGym";
import { colors, fonts } from "../theme";
import type { Units } from "../types";
import { formatPlatesPerSide, type PlatePlan } from "../utils/plates";
import { GymReady, GymSheet, ui } from "./GymSheet";
import { RackEditor } from "./RackEditor";

interface Props {
  weight: number;
  units: Units;
  onSelect: (weight: number) => void;
  onClose: () => void;
}

function PlateDiagram({ plan, units, side }: { plan: PlatePlan; units: Units; side: number }) {
  const largest = plan.plates[0]?.weight || 1;
  return (
    <View style={styles.diagram}>
      <View style={ui.row}>
        <Text style={[ui.caption, { flex: 1 }]}>EACH SIDE</Text>
        <Text style={ui.body}>{side} {units}</Text>
      </View>
      <ScrollView horizontal contentContainerStyle={styles.bar} showsHorizontalScrollIndicator={false}>
        <View style={styles.handle} />
        <View style={styles.collar} />
        {plan.plates.map((plate, index) => (
          <View key={index} style={[styles.plate, {
            height: 48 + Math.round(46 * plate.weight / largest),
            backgroundColor: plate.color,
          }]}>
            <Text style={[styles.plateText, plate.color === "#4D4A44" && { color: colors.text }]}>
              {plate.weight}
            </Text>
          </View>
        ))}
        <View style={styles.sleeve} />
      </ScrollView>
      <Text style={ui.body}>{plan.plates.length ? `${formatPlatesPerSide(plan.plates)} ${units}` : "Empty bar"}</Text>
    </View>
  );
}

export function NearbyLoads({ plan, units, onSelect }: {
  plan: PlatePlan; units: Units; onSelect: (weight: number) => void;
}) {
  return (
    <View style={styles.choices}>
      {[plan.lower, plan.higher].map((value, i) => value === null ? null : (
        <Pressable key={i} style={styles.choice} accessibilityRole="button"
          accessibilityLabel={`Use ${value} ${units}`} onPress={() => onSelect(value)}>
          <Text style={styles.choiceText} numberOfLines={1} adjustsFontSizeToFit>
            {value} {units}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

// Keep one-tap alternatives beside the weight, before the set is logged.
export function PlateWarning({ weight, plan, units, onSelect }: Omit<Props, "onClose"> & { plan: PlatePlan }) {
  return (
    <View style={styles.warning}>
      <Text style={styles.warningText} accessibilityLiveRegion="polite">{weight} {units} unavailable</Text>
      <NearbyLoads plan={plan} units={units} onSelect={onSelect} />
    </View>
  );
}

export function PlateCalculator({ weight, units, onSelect, onClose }: Props) {
  const { rack, calculate } = usePlates(units);
  const [preview, setPreview] = useState(weight);
  const [editing, setEditing] = useState(false);
  const plan = calculate(preview);
  if (editing) return <RackEditor units={units} onClose={() => setEditing(false)} />;
  return (
    <GymSheet title="Plates" label="PLATE CALCULATOR" onClose={onClose}>
      <GymReady>
        <View style={ui.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
              {preview} <Text style={styles.unit}>{units}</Text>
            </Text>
            <Text style={ui.detail}>{rack.bar} {units} bar included</Text>
          </View>
          <Pressable onPress={() => setEditing(true)} accessibilityRole="button"
            accessibilityLabel="Edit gym plates" style={ui.secondary}>
            <Text style={ui.link}>GYM PLATES ›</Text>
          </Pressable>
        </View>
        {plan.available ? (
          <>
            <PlateDiagram plan={plan} units={units} side={Number(((preview - rack.bar) / 2).toFixed(2))} />
            {(plan.lower !== null || plan.higher !== null) && (
              <View style={ui.row}>
                {[plan.lower, plan.higher].map((load, i) => load === null ? null : (
                  <Pressable key={i} accessibilityRole="button" style={[ui.secondary, { flex: 1 }]}
                    accessibilityLabel={`Preview ${load} ${units}`} onPress={() => setPreview(load)}>
                    <Text style={ui.link}>{i ? "+" : "−"} {Math.abs(Number((load - preview).toFixed(2)))} {units}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Pressable onPress={() => onSelect(preview)} accessibilityRole="button" style={ui.primary}>
              <Text style={ui.action}>USE {preview} {units.toUpperCase()}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={ui.error}>{plan.error}. Choose a nearby weight for this workout.</Text>
            <NearbyLoads plan={plan} units={units} onSelect={onSelect} />
          </>
        )}
      </GymReady>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  warning: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center", marginTop: 4 },
  warningText: { color: colors.pr, fontFamily: fonts.semiBold, fontSize: 14, flexGrow: 1 },
  choices: { flexDirection: "row", flexGrow: 1, gap: 6 },
  choice: { flex: 1, minWidth: 74, minHeight: 44, paddingHorizontal: 5, alignItems: "center",
    justifyContent: "center", borderWidth: 1, borderColor: colors.pr, backgroundColor: colors.prGlow },
  choiceText: { fontFamily: fonts.monoBold, color: colors.pr, fontSize: 13 },
  total: { color: colors.text, fontFamily: fonts.display, fontSize: 42, lineHeight: 54 },
  unit: { fontSize: 22, color: "#B9B4AA" },
  diagram: { backgroundColor: colors.surfaceElevated, padding: 14 },
  bar: { flexGrow: 1, minHeight: 122, alignItems: "center" },
  handle: { height: 9, width: 44, backgroundColor: "#AAA399" },
  collar: { height: 38, width: 9, backgroundColor: colors.text, marginRight: 2 },
  plate: { justifyContent: "center", minWidth: 29, paddingHorizontal: 3, marginRight: 2 },
  plateText: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.bg, textAlign: "center" },
  sleeve: { flex: 1, minWidth: 32, height: 16, backgroundColor: "#B9B4AA" },
});
