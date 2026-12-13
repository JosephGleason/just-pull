import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { syncState } from "@legendapp/state";
import { useSelector } from "@legendapp/state/react";
import { auth$ } from "../lib/auth";
import { backupReader } from "../lib/backupReader";
import { current_session$, workouts$ } from "../lib/store";
import { colors, fonts } from "../theme";
import {
  type BackupResult, type BackupSnapshot, isVerified, verifyWorkoutBackup,
} from "../workoutBackup";

type Check = { key: string; result: BackupResult | null; time: number };

function useWorkoutBackup() {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== "background");
  const [attempt, setAttempt] = useState(0);
  const [check, setCheck] = useState<Check>();
  const confirmed = useRef<Check | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => sub.remove();
  }, []);

  // Legend mutates objects in place. Freeze the exact content being checked so
  // a late reply can never mark a newer set (or a different user) as backed up.
  const key = useSelector(() => {
    if (!active || !focused) return null;
    const uid = auth$.uid.get();
    if (!uid) return null;
    const history = workouts$.get();
    const session = current_session$.get();
    const logs = syncState(workouts$);
    const draft = syncState(current_session$);
    if (!logs.isPersistLoaded.get() || !draft.isPersistLoaded.get()) return null;
    return JSON.stringify({
      uid, history: Object.values(history ?? {}), active: session?.data ? session : null,
      // Recheck as soon as an outstanding write settles, even if the local
      // content didn't change. A queued write alone is never proof of success.
      saving: !!(logs.isSetting.get() || draft.isSetting.get()),
    });
  });
  useEffect(() => {
    if (!key) return;
    const recent = confirmed.current;
    if (recent?.key === key && Date.now() - recent.time < 5 * 60_000) return;
    confirmed.current = null;
    setCheck(undefined);
    const snapshotKey = key;
    const snapshot: BackupSnapshot = JSON.parse(key);
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    function run(retries: number) {
      const request = new AbortController();
      controller = request;
      function finish(result: BackupResult | null) {
        if (stopped || request.signal.aborted) return;
        clearTimeout(deadline);
        const completed = { key: snapshotKey, result, time: Date.now() };
        setCheck(completed);
        if (result && isVerified(result)) {
          confirmed.current = completed;
        } else if (retries < 2 && (!result || result.total || result.active !== "none")) {
          retry = setTimeout(() => run(retries + 1), retries ? 30_000 : 5_000);
        }
      }
      deadline = setTimeout(() => {
        finish(null);
        request.abort();
      }, 20_000);
      verifyWorkoutBackup(snapshot, backupReader, request.signal).then(finish, () => finish(null));
    }
    // Coalesce the history insertion and the removal of the live session.
    const start = setTimeout(() => run(0), 500);
    return () => {
      stopped = true;
      clearTimeout(start);
      clearTimeout(retry);
      clearTimeout(deadline);
      controller?.abort();
    };
  }, [key, attempt]);

  return {
    check: check?.key === key ? check : undefined,
    refresh: () => {
      confirmed.current = null;
      setCheck(undefined);
      setAttempt(n => n + 1);
    },
  };
}

export function BackupStatus() {
  const { check, refresh } = useWorkoutBackup();
  const [expanded, setExpanded] = useState(false);
  const result = check?.result;
  const verified = !!result && isVerified(result);
  const empty = result?.total === 0 && result.active === "none";
  const count = result?.total ?? 0;
  const label = !check ? "Checking backup…"
    : empty ? "No workouts to back up"
    : !result ? "Backup unconfirmed"
    : !verified ? "Waiting for backup"
    : result.active === "matched" ? (count ? "Workouts & session backed up" : "Open session backed up")
    : `${count} workout${count === 1 ? "" : "s"} backed up`;
  const tint = verified ? colors.green : empty || !check ? colors.textSecondary : colors.pr;
  const detail = !check ? "Comparing your workouts with your cloud account."
    : empty ? "Your first workout will appear here once you log it."
    : !result ? "Couldn’t reach or verify your cloud copy. Check your connection and try again."
    : [
        count ? `${result.matched} of ${count} saved workout${count === 1 ? " matches" : "s match"} the cloud.` : "",
        result.active === "matched" ? "Your open session matches the cloud." :
          result.active === "missing" ? "Your open session hasn’t matched yet." : "",
        verified ? "Checked at " + new Date(check.time).toLocaleTimeString([], {
          hour: "numeric", minute: "2-digit",
        }) + "." : "Give sync a moment, then check again.",
      ].filter(Boolean).join(" ");

  return (
    <View style={styles.panel}>
      <Pressable accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={[styles.light, { backgroundColor: tint }]} />
        <Text style={[styles.label, { color: tint }]}>{label}</Text>
        <Text style={styles.toggle}>{expanded ? "−" : "+"}</Text>
      </Pressable>
      {expanded && (
        <View style={styles.detail}>
          <Text style={styles.copy}>{detail}</Text>
          {!!check && !verified && !empty && (
            <Text style={styles.copy}>Stay signed in and keep the app installed until it matches.</Text>
          )}
          <Pressable onPress={refresh} accessibilityRole="button" disabled={!check}
            style={styles.retry}>
            <Text style={styles.button}>{check ? "CHECK AGAIN" : "CHECKING…"}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderBottomWidth: 1, borderColor: colors.hairline },
  row: { minHeight: 46, flexDirection: "row", paddingHorizontal: 20, alignItems: "center", gap: 10 },
  pressed: { backgroundColor: colors.surfaceElevated },
  light: { width: 7, height: 7 },
  label: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 12 },
  toggle: { fontFamily: fonts.mono, fontSize: 18, color: colors.textSecondary },
  detail: { paddingHorizontal: 20, paddingBottom: 6, gap: 4 },
  copy: { color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  button: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.accentHot, letterSpacing: 1 },
});
