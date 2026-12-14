import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSelector } from "@legendapp/state/react";
import { profile$ } from "../lib/store";
import { useGym } from "../hooks/useGym";
import { liftRest, readRest } from "../liftRest";
import { formatTime } from "../utils/date";
import { colors, fonts } from "../theme";
import type { ExerciseType } from "../types";
import { GymReady, GymSheet, ui } from "./GymSheet";

type Lift = { key: string; name: string; type: ExerciseType };
const clock = (seconds: number) => seconds ? formatTime(seconds) : "Off";

export function LiftRest({ lift, upcoming = false, deferred = false }: { lift: Lift; upcoming?: boolean; deferred?: boolean }) {
  const { gym, status } = useGym();
  const profile = useSelector(profile$);
  const [open, setOpen] = useState(false);
  const info = liftRest(gym, lift, profile);
  const label = status === "ready" ? clock(info.seconds).toUpperCase() : "…";
  return (
    <>
      <Pressable style={styles.trigger} onPress={() => setOpen(true)} accessibilityRole="button"
        accessibilityLabel={`Set rest for ${lift.name}`} accessibilityValue={{ text: label }}
        accessibilityHint="Applies after your next set. Keeps the current countdown running.">
        {deferred ? <Text style={styles.upcoming}>AFTER THIS SET</Text> : upcoming && <Text style={styles.upcoming}>AFTER THIS SET</Text>}
        <Text style={styles.link}>{deferred ? "NO REST" : `REST ${label}`} ›</Text>
      </Pressable>
      {open && (
        <GymSheet title={lift.name} label="Rest timer" onClose={() => setOpen(false)}>
          <GymReady>
            {deferred && <Text style={ui.detail}>This superset goes straight to the other lift. Choose PAIRS to rest after each set.</Text>}
            <RestEditor lift={lift} info={info} onClose={() => setOpen(false)} />
          </GymReady>
        </GymSheet>
      )}
    </>
  );
}

function RestEditor({ lift, info, onClose }: {
  lift: Lift; info: ReturnType<typeof liftRest>; onClose: () => void;
}) {
  const { store } = useGym();
  const [minutes, setMinutes] = useState(() => String(Math.floor(info.seconds / 60)));
  const [seconds, setSeconds] = useState(() => String(info.seconds % 60).padStart(2, "0"));
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const value = readRest(minutes, seconds);
  const choose = (n: number) => {
    setMinutes(String(Math.floor(n / 60)));
    setSeconds(String(n % 60).padStart(2, "0"));
  };
  async function save(next: number | null | undefined) {
    if (next === null || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(false);
    try {
      await store.saveRest(lift.key, next);
      onClose();
    } catch {
      setError(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Text style={ui.detail}>
        Applies after your next set of {lift.name} and on future days. A running timer keeps its finish time.
      </Text>
      <View style={styles.presets}>
        {[0, 30, 60, 90, 120, 180].map(n => (
          <Pressable key={n} onPress={() => choose(n)} disabled={busy}
            accessibilityRole="button" accessibilityLabel={n ? `Rest ${n} seconds` : "Turn rest off"}
            accessibilityState={{ selected: value === n }}
            style={[styles.preset, value === n && styles.selected]}>
            <Text style={[styles.presetLabel, value === n && styles.link]}>{clock(n).toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
      <View style={ui.row}>
        <View style={styles.field}>
          <Text style={ui.caption}>MINUTES</Text>
          <TextInput selectTextOnFocus accessibilityLabel="Rest minutes" value={minutes} keyboardType="number-pad"
            maxLength={3} onChangeText={setMinutes} style={[ui.input, styles.value]} editable={!busy} />
        </View>
        <View style={styles.field}>
          <Text style={ui.caption}>SECONDS</Text>
          <TextInput selectTextOnFocus accessibilityLabel="Rest seconds" value={seconds} keyboardType="number-pad"
            maxLength={3} onChangeText={setSeconds} style={[ui.input, styles.value]} editable={!busy}
            returnKeyType="done" onSubmitEditing={() => save(value)} />
        </View>
      </View>
      {value === null && <Text style={ui.error}>Use 0–99 minutes and 0–59 seconds.</Text>}
      {error && <Text style={ui.error}>Couldn’t save that timer on this phone. Try again.</Text>}
      <Pressable style={[ui.primary, (busy || value === null) && ui.disabled]} accessibilityRole="button"
        accessibilityLabel="Save lift timer" disabled={busy || value === null} onPress={() => save(value)}>
        <Text style={ui.action}>{busy ? "SAVING…" : value === null ? "SAVE TIMER" :
          value === 0 ? "SAVE · TIMER OFF" : `SAVE ${clock(value)} REST`}</Text>
      </Pressable>
      <Pressable style={styles.reset} accessibilityRole="button" accessibilityLabel="Use default rest"
        disabled={busy} onPress={() => info.custom == null ? onClose() : save(undefined)}>
        <Text style={styles.link}>USE {info.kind.toUpperCase()} DEFAULT · {clock(info.fallback).toUpperCase()}</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { minHeight: 44, paddingHorizontal: 5, justifyContent: "center", alignItems: "center" },
  upcoming: { fontFamily: fonts.mono, color: "#B9B4AA", fontSize: 9, letterSpacing: .25 },
  link: { fontFamily: fonts.monoBold, color: colors.accentHot, fontSize: 12 },
  field: { flex: 1, gap: 5 },
  value: { fontFamily: fonts.monoBold, fontSize: 21, textAlign: "center" },
  presets: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  preset: { flexBasis: "30%", flexGrow: 1, minHeight: 46, borderColor: colors.hairlineStrong,
    borderWidth: 1, justifyContent: "center", alignItems: "center" },
  selected: { backgroundColor: colors.accentGlow, borderColor: colors.accent },
  presetLabel: { fontFamily: fonts.monoBold, color: colors.text, fontSize: 14 },
  reset: { justifyContent: "center", alignItems: "center", minHeight: 44 },
});
