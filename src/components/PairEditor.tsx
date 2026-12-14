import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { pairing, togglePair } from "../dayPlan";
import { scheduledKey } from "../swaps";
import { colors, fonts } from "../theme";
import type { CurrentSessionData, LiftPair } from "../types";
import { GymSheet, ui } from "./GymSheet";

type Props = {
  session: CurrentSessionData;
  targets: number[];
  onSave: (pairs: LiftPair[]) => boolean;
  onClose: () => void;
};

export function PairEditor({ session, targets, onSave, onClose }: Props) {
  const [first, setFirst] = useState<string>();
  const [pairs, setPairs] = useState(session.pairs ?? []);
  const [error, setError] = useState(false);
  const lifts = session.exercises.map((lift, i) => ({
    key: scheduledKey(lift), name: lift.name, left: targets[i] - lift.sets.length,
    skipped: session.position?.skipped.includes(i),
  }));
  const available = lifts.filter(lift => lift.left > 0 && !lift.skipped && !pairing(pairs, lift.key));
  const name = (key: string) => lifts.find(l => l.key === key)?.name ?? key;

  function choose(key: string) {
    if (!first) setFirst(key);
    else {
      if (first !== key) setPairs(togglePair(pairs, first, key));
      setFirst(undefined);
    }
  }

  return (
    <GymSheet label="Supersets" title="Pair exercises" onClose={onClose}
      onBack={first ? () => setFirst(undefined) : undefined}
      footer={(
        <>
          {error && <Text style={ui.error}>Your workout changed. Close and reopen Pairs.</Text>}
          <Pressable accessibilityRole="button" style={[ui.primary, !!first && ui.disabled]}
            disabled={!!first} accessibilityState={{ disabled: !!first }}
            onPress={() => onSave(pairs) ? onClose() : setError(true)}>
            <Text style={ui.action}>APPLY PAIRS</Text>
          </Pressable>
        </>
      )}>
      <Text style={ui.detail}>Log a set and the other exercise opens automatically. Each keeps its own weight and reps. Extra sets continue on their own.</Text>
      {pairs.map((pair, i) => (
        <View key={pair.first} style={styles.pair}>
          <Text style={ui.caption}>SUPERSET {String.fromCharCode(65 + i)}</Text>
          <Text style={ui.body}>{name(pair.first)} + {name(pair.second)}</Text>
          <View style={ui.row}>
            {[false, true].map(each => (
              <Pressable key={String(each)} accessibilityRole="button" accessibilityState={{ selected: pair.restEach === each }}
                accessibilityLabel={`Rest after ${each ? "each" : "both"} for ${name(pair.first)} and ${name(pair.second)}`}
                style={[styles.switch, pair.restEach === each && styles.chosen]}
                onPress={() => setPairs(pairs.map(p => p === pair && p.restEach !== each
                  ? { first: p.first, second: p.second, restEach: each } : p))}>
                <Text style={styles.switchText}>{each ? "Rest after each" : "Rest after both"}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={styles.remove} accessibilityRole="button"
            accessibilityLabel={`Unpair ${name(pair.first)} and ${name(pair.second)}`}
            onPress={() => { setFirst(undefined); setPairs(togglePair(pairs, pair.first)); }}>
            <Text style={ui.link}>UNPAIR</Text>
          </Pressable>
        </View>
      ))}
      {available.length >= 2 ? (
        <>
          <Text style={ui.caption}>{first ? `PAIR ${name(first).toUpperCase()} WITH…` : "CHOOSE TWO EXERCISES"}</Text>
          {available.map(lift => (
            <Pressable key={lift.key} accessibilityRole="button" accessibilityLabel={`Select ${lift.name} for superset`}
              accessibilityState={{ selected: first === lift.key }} onPress={() => choose(lift.key)}
              style={[styles.lift, first === lift.key && styles.chosen]}>
              <Text style={[ui.body, { flex: 1 }]}>{lift.name}</Text>
              <Text style={ui.link}>{first === lift.key ? "DESELECT" : `${lift.left} LEFT +`}</Text>
            </Pressable>
          ))}
        </>
      ) : <Text style={ui.detail}>{pairs.length ? "No more pairs available." : "You need two unfinished exercises. Reopen a skipped lift from its tab to include it."}</Text>}
      {pairs.length > 0 && <Text style={ui.detail}>Rest after both uses the timer of the second exercise you log. Skipping or finishing one frees the other.</Text>}
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  pair: { gap: 8, borderBottomColor: colors.hairline, borderBottomWidth: 1 },
  lift: { ...ui.row, paddingHorizontal: 12, minHeight: 50, borderWidth: 1, borderColor: colors.hairlineStrong },
  switch: { ...ui.secondary, flex: 1, paddingHorizontal: 4 },
  switchText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text, textAlign: "center" },
  chosen: { backgroundColor: colors.accentGlow, borderColor: colors.accent },
  remove: { minHeight: 44, justifyContent: "center", alignSelf: "flex-end", paddingHorizontal: 6 },
});
