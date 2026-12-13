import { movementKey } from "./program";
import type { GymPreferences } from "./gymData";
import type { ExerciseType, ProfileRow } from "./types";

type Defaults = Pick<ProfileRow, "rest_timer_compound" | "rest_timer_accessory">;

export function liftRest(
  gym: GymPreferences,
  lift: { key: string; type: ExerciseType },
  profile?: Defaults | null,
) {
  const accessory = lift.type === "black";
  const fallback = accessory ? profile?.rest_timer_accessory ?? 90 : profile?.rest_timer_compound ?? 180;
  const custom = gym.rests?.[movementKey(lift.key)];
  return { seconds: custom ?? fallback, fallback, custom, kind: accessory ? "accessory" : "compound" };
}

export function readRest(minutes: string, seconds: string) {
  const m = minutes.trim(), s = seconds.trim();
  if (!m && !s) return null;
  if (m && !/^\d{1,2}$/.test(m)) return null;
  if (s && !/^[0-5]?\d$/.test(s)) return null;
  return Number(m) * 60 + Number(s);
}
