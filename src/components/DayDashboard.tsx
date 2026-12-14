import React, { useEffect, useMemo, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useSelector } from "@legendapp/state/react";
import { timeEstimate, typicalPace } from "../estimate";
import { useGym } from "../hooks/useGym";
import { useWorkoutHistory } from "../hooks/useWorkoutHistory";
import { profile$ } from "../lib/store";
import type { CurrentSessionData, ProfileRow, WorkoutPosition } from "../types";
import { colors, fonts } from "../theme";
import { GymSheet, ui } from "./GymSheet";

type Props = {
  session: CurrentSessionData;
  targets: number[];
  position: WorkoutPosition;
  elapsed?: string;
  entry?: string;
};

export function DayDashboard({ session, targets, position, elapsed, entry }: Props) {
  const { gym } = useGym();
  const profile = useSelector(profile$) as ProfileRow | undefined;
  const history = useWorkoutHistory();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pace = useMemo(() => typicalPace(history, session.day), [history, session.day]);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = setInterval(refresh, 30000);
    const foreground = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { clearInterval(timer); foreground.remove(); };
  }, []);
  const active = !!session.started_at;
  const { total, logged, finished, lifts, left, minutes, finish, samples } =
    timeEstimate(session, targets, position, pace, gym, profile, now);
  const summary = `${finished}/${lifts} lifts · ${logged}/${total} sets · ${left} left`;
  const timing = !left ? "Ready to review" : active ? `~${minutes} min left · Ends ~${finish}` : `~${minutes} min`;
  const source = samples ? "Your pace" : "Plan estimate";

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Workout time estimate. ${summary}. ${timing}`}
        onPress={() => setOpen(true)} style={elapsed != null ? styles.live : styles.dashboard}>
        {elapsed != null ? (
          <>
            <Text style={styles.clock} numberOfLines={1} adjustsFontSizeToFit>● {elapsed}</Text>
            <Text style={styles.end} numberOfLines={1} adjustsFontSizeToFit>{left ? `Ends ~${finish}` : "Review"}</Text>
          </>
        ) : (
          <>
            {!!entry && <Text style={styles.entry}>{entry}</Text>}
            {active && <Text style={styles.count}>{summary}</Text>}
            <View style={styles.timeLine}>
              <Text style={styles.time}>{timing} ›</Text>
              {!active && <Text style={styles.source}>{source}</Text>}
            </View>
          </>
        )}
      </Pressable>
      {open && (
        <GymSheet label="Workout time estimate" title={left ? `About ${minutes} min${active ? " left" : ""}` : "Ready for review"}
          onClose={() => setOpen(false)}>
          <Text style={ui.body}>{summary}</Text>
          {left > 0 && (
            <>
              <Text style={ui.body}>{active ? "Estimated finish" : "If you begin now, estimated finish"} · {finish}</Text>
              <Text style={ui.detail}>{samples
                ? `Based on your pace across ${samples} complete timed Day ${session.day} workout${samples === 1 ? "" : "s"}.`
                : "Based on 45 seconds per set, your rest timers and a minute to change stations. Complete a timed workout on this day to use your own pace."}</Text>
              <Text style={ui.detail}>The estimate updates as you log sets. It includes unfinished sets you skipped. Warm-ups and longer breaks can change the finish time.</Text>
            </>
          )}
        </GymSheet>
      )}
    </>
  );
}

export function PlanRecovery({ retry, reset }: { retry: () => void; reset: () => void }) {
  return (
    <View style={styles.dashboard}>
      <Text style={ui.error}>Couldn’t read your preparation. Your workout history is safe.</Text>
      <View style={[ui.row, { flexWrap: "wrap" }]}>
        <Pressable style={ui.secondary} accessibilityRole="button" onPress={retry}><Text style={ui.link}>TRY AGAIN</Text></Pressable>
        <Pressable style={ui.secondary} accessibilityRole="button" onPress={reset}><Text style={ui.link}>USE REGULAR PLAN</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dashboard: { paddingVertical: 10, paddingHorizontal: 16, minHeight: 46, justifyContent: "center", gap: 5,
    borderBottomWidth: 1, borderBottomColor: colors.hairline },
  timeLine: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  entry: { fontFamily: fonts.semiBold, fontSize: 17, color: colors.text },
  count: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  time: { color: colors.accentHot, fontSize: 14, fontFamily: fonts.semiBold },
  source: { fontFamily: fonts.medium, fontSize: 13, color: "#B9B4AA" },
  live: { minHeight: 46, flex: 1, justifyContent: "center", gap: 2 },
  clock: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12 },
  end: { color: "#B9B4AA", fontFamily: fonts.medium, fontSize: 12 },
});
