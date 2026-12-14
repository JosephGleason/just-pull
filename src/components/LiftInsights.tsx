import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMeasures } from "../hooks/useMeasures";
import { useWorkoutHistory } from "../hooks/useWorkoutHistory";
import { liftInsights, milestone, singleLoad, type Insight } from "../liftInsights";
import { pairedLift } from "../setEntry";
import { colors, fonts, forgeStyles } from "../theme";
import { GymSheet, ui } from "./GymSheet";

type Format = ReturnType<typeof useMeasures>;

function labels(info: Insight, { units, display }: Format) {
  const { lift, current, baseline, latestComplete, change, steady, priorCycle } = info;
  const perHand = pairedLift(lift);
  const plus = lift.key.startsWith("chinups") ? "+" : "";
  const suffix = `${units}${perHand ? " each" : ""}`;
  const weight = (value: number) => `${plus}${singleLoad(lift, display(value))} ${suffix}`;
  const next = milestone(info, units, display);
  const delta = change != null ? singleLoad(lift, display(change)) : 0;
  const comparison = priorCycle ? `vs cycle ${info.cycle - 1}` : `in cycle ${info.cycle}`;
  let trend = "First full workout";
  if (info.deload) trend = "Lighter cycle";
  else if (!latestComplete) trend = "Partial lift · trend unchanged";
  else if (steady >= 3) trend = `Steady for ${steady} cycles`;
  else if (delta > 0) trend = `+${delta} ${suffix} ${comparison}`;
  else if (delta < 0) trend = `${Math.abs(delta)} ${suffix} lighter ${comparison}`;
  else if (current && baseline && current.averageReps > baseline.averageReps + .005)
    trend = `More reps per set ${comparison}`;
  else if (current && baseline && current.sets > baseline.sets) trend = `More sets ${comparison}`;
  else if (change != null) trend = `Same weight ${comparison}`;
  else if (info.cycles.length > 1) trend = `Cycle ${info.cycle} best`;
  return {
    weight, trend,
    improving: latestComplete && (delta > 0 || trend.startsWith("More ")),
    marker: next && `${plus}${next.next} ${suffix} · ${next.left} ${units} away`,
  };
}

function day(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function LiftInsights() {
  const history = useWorkoutHistory();
  const format = useMeasures();
  const all = useMemo(() => liftInsights(history), [history]);
  const [selected, setSelected] = useState<Insight>();
  const active = selected && all.find(i => i.lift.key === selected.lift.key && i.lift.reps === selected.lift.reps);

  return (
    <View>
      <View style={forgeStyles.headerSlab}>
        <Text style={forgeStyles.fLabel}>PROGRESS · BY REP TARGET</Text>
        <Text style={forgeStyles.fDisplay}>LIFTS<Text style={forgeStyles.accentDot}>.</Text></Text>
        <Text style={ui.detail}>{all.length
          ? "Tap a lift for cycle trends, rep bests and the next milestone. Swaps have their own history."
          : "Save a workout to see your first lifts here. Each rep target gets its own history."}</Text>
      </View>
      {all.map(info => {
        const { trend, improving, weight } = labels(info, format);
        return (
          <Pressable style={styles.line} key={`${info.lift.key}/${info.lift.reps}`} accessibilityRole="button"
            accessibilityLabel={`Progress for ${info.lift.name}, ${info.lift.reps} reps`} onPress={() => setSelected(info)}>
            <View style={styles.info}>
              <Text style={styles.name}>{info.lift.name} · {info.lift.reps} reps</Text>
              <Text style={[styles.trend, improving && styles.gain]}>{trend}</Text>
              {!!info.best && <Text style={styles.best}>Best across all sets · {weight(info.best.weight)}</Text>}
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        );
      })}
      {active && <Details info={active} onClose={() => setSelected(undefined)} />}
    </View>
  );
}

export function LiftProgressLink({ liftKey, name, reps }: { liftKey: string; name: string; reps: number }) {
  const [open, setOpen] = useState(false);
  const history = useWorkoutHistory();
  const info = useMemo(() => open ? liftInsights(history, liftKey).find(i => i.lift.reps === reps) : undefined,
    [history, open, liftKey, reps]);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Progress for ${name}, ${reps} reps`}
        style={styles.link} onPress={() => setOpen(true)}>
        <Text style={ui.link}>LIFT PROGRESS ›</Text>
      </Pressable>
      {open && (info
        ? <Details info={info} onClose={() => setOpen(false)} />
        : <GymSheet label="Lift progress" title={name} onClose={() => setOpen(false)}>
            <Text style={ui.body}>Save your first {name} workout at the {reps}-rep target to start tracking this lift.</Text>
          </GymSheet>)}
    </>
  );
}

function Details({ info, onClose }: { info: Insight; onClose: () => void }) {
  const format = useMeasures();
  const { trend, improving, weight, marker } = labels(info, format);
  const { best, lift, repBests, cycles, steady } = info;
  const [showAll, setShowAll] = useState(false);
  const latest = [...cycles].reverse().slice(0, 6);
  return (
    <GymSheet label="Lift progress" title={`${lift.name} · ${lift.reps} reps`} onClose={onClose}>
      <Text style={ui.caption}>LAST LOGGED · {day(info.date).toUpperCase()}</Text>
      <Text style={[styles.headline, improving && styles.gain]}>{trend}</Text>
      {steady >= 3 && <Text style={ui.detail}>Your best weight, sets and average reps per set have stayed the same. This may be a plateau.</Text>}
      {info.deload && <Text style={ui.detail}>Lighter cycles are left out of comparisons.</Text>}
      {!info.deload && !info.latestComplete && (
        <Text style={ui.detail}>Only a workout with every planned set at the rep goal or higher counts toward the cycle trend.</Text>
      )}
      {best && (
        <View style={styles.block}>
          <Text style={ui.caption}>BEST ACROSS ALL SETS</Text>
          <Text style={styles.headline}>{weight(best.weight)}</Text>
          <Text style={ui.detail}>{best.sets} sets · {day(best.date)}</Text>
          <Text style={ui.caption}>NEXT MILESTONE</Text>
          <Text style={styles.goal}>{marker}</Text>
          <Text style={ui.detail}>A round number to track. Your next training weight stays in Targets.</Text>
        </View>
      )}
      {latest.length > 0 && (
        <View style={styles.list}>
          <Text style={ui.caption}>CYCLE BESTS · MOST RECENT FIRST</Text>
          {latest.map(item => (
            <View key={item.cycle} style={styles.cycle}>
              <View style={ui.row}>
                <Text style={[ui.detail, styles.info]}>Cycle {item.cycle} · {item.sets} sets</Text>
                <Text style={styles.value}>{weight(item.weight)}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.bar, { width: best?.weight ? `${100 * item.weight / best.weight}%` : 0 }]} />
              </View>
            </View>
          ))}
          <Text style={ui.detail}>The heaviest weight you completed on every planned set at this rep target. A single heavier set won’t raise the bar.</Text>
        </View>
      )}
      <View style={styles.list}>
        <Text style={ui.caption}>REP BESTS AT EACH WEIGHT</Text>
        {repBests.slice(0, showAll ? undefined : 5).map(record => (
          <View key={record.weight} style={styles.cycle}>
            <Text style={styles.value}>{weight(record.weight)} × {record.reps} reps</Text>
            <Text style={ui.detail}>{day(record.date)}{record.prior != null
              ? ` · +${record.reps - record.prior} vs previous best` : ""}</Text>
          </View>
        ))}
        {!repBests.length && <Text style={ui.detail}>Finish a set at your rep target to see a first rep best.</Text>}
        {repBests.length > 5 && (
          <Pressable accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={styles.link}>
            <Text style={ui.link}>{showAll ? "SHOW FEWER" : `SHOW ALL ${repBests.length} WEIGHTS`}</Text>
          </Pressable>
        )}
        <Text style={ui.detail}>Rep bests use single successful sets, including sets from shorter workouts. They don’t award record stars.</Text>
      </View>
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  line: { ...ui.row, paddingVertical: 14, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  info: { flex: 1, gap: 4 },
  name: { fontFamily: fonts.semiBold, fontSize: 18, color: colors.text },
  trend: { fontFamily: fonts.medium, fontSize: 15, color: colors.accentHot },
  gain: { color: colors.green },
  best: { color: "#B9B4AA", fontFamily: fonts.medium, fontSize: 14 },
  chevron: { fontFamily: fonts.medium, fontSize: 24, color: colors.accentHot },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  headline: { fontFamily: fonts.semiBold, fontSize: 21, color: colors.text },
  goal: { fontFamily: fonts.semiBold, fontSize: 18, color: colors.accentHot },
  block: { backgroundColor: colors.surfaceElevated, padding: 14, gap: 8 },
  list: { gap: 10, paddingTop: 8 },
  cycle: { gap: 5 },
  value: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.text, flexShrink: 1 },
  track: { height: 4, backgroundColor: colors.hairlineStrong },
  bar: { backgroundColor: colors.accent, height: 4 },
});
