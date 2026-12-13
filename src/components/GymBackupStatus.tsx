import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useGym } from "../hooks/useGym";
import { colors, fonts } from "../theme";

export function GymBackupStatus() {
  const { store, status, backup, checkedAt, gym } = useGym();
  const [open, setOpen] = useState(false);
  const unavailable = status === "error";
  const checking = status === "loading" || backup === "checking";
  const verified = backup === "verified";
  const empty = backup === "empty";
  const capacity = backup === "capacity";
  const warning = unavailable || capacity || backup === "unconfirmed";
  const label = unavailable ? "RETRY" : checking ? "CHECKING" : verified ? "BACKED UP"
    : empty ? "NO CHANGES" : capacity ? "STORAGE FULL" : warning ? "UNCONFIRMED" : "WAITING";
  const count = Object.keys(gym.notes).length;
  const rests = Object.keys(gym.rests ?? {}).length;
  const timers = rests ? `, ${rests} custom rest ${rests === 1 ? "timer" : "timers"}` : "";
  const checked = checkedAt && new Date(checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const detail = unavailable ? "Couldn’t open your gym settings on this phone. Your saved copy is untouched."
    : checking ? "Comparing your notes, timers, units, bars and plates with your account."
    : verified ? `${count} setup ${count === 1 ? "note" : "notes"}${timers}, your unit choice and both plate racks match your account. Checked at ${checked}.`
    : empty ? "No custom settings to back up yet. Set a rest time, pin a note or change a rack to get started."
    : capacity ? "The account copy is full. New changes are on this phone only. Export your data before changing phones, or shorten notes and check again."
    : warning ? "Couldn’t verify the account copy. Your settings are on this phone. We’ll retry automatically when you’re online."
    : "Saved on this phone. Waiting to check the account copy.";
  return (
    <View style={styles.block}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`Gym backup, ${label.toLowerCase()}`} onPress={() => setOpen(!open)} style={styles.row}>
        <Text style={styles.label}>GYM BACKUP</Text>
        <Text style={[styles.status, verified && styles.ok, warning && styles.warn]}>
          {label} {open ? "−" : "+"}
        </Text>
      </Pressable>
      {(open || warning) && <View style={styles.content}>
        <Text style={styles.detail} accessibilityLiveRegion="polite">{detail}</Text>
        {open && !warning && (
          <Text style={styles.detail}>Sign in to the same account on another phone to restore your settings.</Text>
        )}
        <Pressable style={styles.button} accessibilityRole="button" disabled={checking}
          onPress={() => unavailable ? store.load() : store.sync()}>
          <Text style={styles.link}>{checking ? "CHECKING…" : "CHECK GYM BACKUP"}</Text>
        </Pressable>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderBottomWidth: 1, borderColor: colors.hairline },
  row: { flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: 16, gap: 12 },
  label: { flex: 1, color: colors.text, fontFamily: fonts.semiBold, fontSize: 14 },
  status: { color: colors.textSecondary, fontFamily: fonts.monoBold, fontSize: 12 },
  ok: { color: colors.green },
  warn: { color: colors.pr },
  content: { gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
  detail: { fontFamily: fonts.regular, color: "#B9B4AA", fontSize: 14, lineHeight: 20 },
  button: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  link: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.accentHot },
});
