import { movementKey } from "../program";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { NOTE_LENGTH } from "../gym";
import { useGym } from "../hooks/useGym";
import { colors, fonts } from "../theme";
import { GymReady, GymSheet, ui } from "./GymSheet";

type Lift = { key: string; name: string };

export function SetupNote({ lift, inline }: { lift: Lift; inline?: boolean }) {
  const { gym, status } = useGym();
  const note = gym.notes[movementKey(lift.key)];
  const [editing, setEditing] = useState(false);
  const error = status === "error";
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${note ? "Edit" : "Add"} setup note for ${lift.name}`}
        style={inline ? styles.inline : styles.button}
        onPress={() => setEditing(true)}
      >
        <Text style={[styles.label, (note || error) && styles.pinned]}>
          {error ? "RETRY" : inline ? (note ? "EDIT SETUP NOTE ›" : "ADD SETUP NOTE ›") : "NOTE"}
        </Text>
      </Pressable>
      {editing && <NoteEditor lift={lift} onClose={() => setEditing(false)} />}
    </>
  );
}

export function PinnedNote({ lift }: { lift: Lift }) {
  const { gym } = useGym();
  const note = gym.notes[movementKey(lift.key)];
  const [editing, setEditing] = useState(false);
  if (!note) return null;
  return (
    <>
      <Pressable style={styles.strip} onPress={() => setEditing(true)}
        accessibilityRole="button" accessibilityLabel={`Pinned note. ${note}. Tap to edit.`}>
        <Text style={styles.tag}>PINNED</Text>
        <Text style={styles.text} numberOfLines={2}>{note}</Text>
        <Text style={ui.link}>›</Text>
      </Pressable>
      {editing && <NoteEditor lift={lift} onClose={() => setEditing(false)} />}
    </>
  );
}

function NoteEditor({ lift, onClose }: { lift: Lift; onClose: () => void }) {
  const { gym, status, store } = useGym();
  const saved = gym.notes[movementKey(lift.key)] ?? "";
  const [draft, setDraft] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(false);
  const [error, setError] = useState(false);
  const value = draft ?? saved;
  const disabled = status !== "ready" || busy || !value.trim() || value.trim() === saved;

  async function save(text: string) {
    if (busy) return;
    setBusy(true);
    try {
      await store.saveNote(lift.key, text);
      onClose();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <GymSheet title={lift.name} label="SETUP NOTE" onClose={onClose} busy={busy}>
      <GymReady>
        <Text style={ui.body}>What do you want to remember next time?</Text>
        <TextInput multiline style={[ui.input, styles.note]} value={value}
          placeholder="Seat 4, back pad 2, use the short handles"
          placeholderTextColor={colors.textSecondary} selectionColor={colors.accentHot}
          accessibilityLabel="Setup reminder" textAlignVertical="top" maxLength={NOTE_LENGTH}
          editable={!busy} onChangeText={text => { setDraft(text); setRemove(false); setError(false); }} />
        <View style={ui.row}>
          <Text style={[ui.detail, { flex: 1 }]}>Shared across rep ranges. Syncs to your account. Keep private details out of notes.</Text>
          <Text style={ui.caption}>{value.length}/{NOTE_LENGTH}</Text>
        </View>
        {error && <Text style={ui.error} accessibilityRole="alert">Couldn’t save. Your previous note is unchanged. Try again.</Text>}
        {remove ? (
          <>
            <Text style={ui.body}>Remove the note for {lift.name}?</Text>
            <View style={ui.row}>
              <Pressable accessibilityRole="button" style={[ui.secondary, { flex: 1 }]} onPress={() => setRemove(false)}>
                <Text style={ui.link}>KEEP NOTE</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={[ui.primary, { flex: 1 }]} disabled={busy} onPress={() => save("")}>
                <Text style={ui.action}>REMOVE</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Pressable accessibilityRole="button" disabled={disabled} style={[ui.primary, disabled && ui.disabled]}
              onPress={() => save(value)}>
              <Text style={ui.action}>{busy ? "SAVING…" : saved ? "SAVE NOTE" : "PIN NOTE"}</Text>
            </Pressable>
            {!!saved && <Pressable accessibilityRole="button" style={ui.secondary} disabled={busy} onPress={() => setRemove(true)}>
              <Text style={ui.link}>REMOVE NOTE</Text>
            </Pressable>}
          </>
        )}
      </GymReady>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  inline: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  button: { minHeight: 44, minWidth: 58, paddingHorizontal: 8, alignItems: "center", justifyContent: "center",
    borderColor: colors.hairlineStrong, borderWidth: 1 },
  label: { fontFamily: fonts.monoBold, color: colors.accentHot, fontSize: 12, letterSpacing: 0.5 },
  pinned: { color: colors.pr },
  strip: { minHeight: 44, flexDirection: "row", gap: 10, alignItems: "center",
    backgroundColor: colors.prGlow, borderLeftColor: colors.pr, borderLeftWidth: 2,
    paddingVertical: 6, paddingHorizontal: 10 },
  tag: { fontFamily: fonts.monoBold, color: colors.pr, fontSize: 10, letterSpacing: 1 },
  text: { flex: 1, fontFamily: fonts.medium, color: colors.text, fontSize: 15, lineHeight: 19 },
  note: { minHeight: 100, maxHeight: 160, lineHeight: 23 },
});
