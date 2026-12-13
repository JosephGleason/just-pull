import type { GuideKey } from "./catalog";
import { pose } from "./poses";
import { Drawing, frames } from "./drawing";
import { background, barbell, legGear, handGear, sharedGear } from "./equipment";
import { arm, head, leg, trunk } from "./athlete";

function draw(key: GuideKey, second: boolean) {
  const d = new Drawing(pose(key, second));
  const bar = ["deadlift", "squat", "bench", "incline_press", "bb_rows", "ohp"].includes(key);
  const rear = d.az > 2.35;
  const hand = (sign: number) => {
    const at = arm(d, sign);
    if (!bar) handGear(d, key, sign, at);
  };
  background(d, key);
  leg(d, 1, key === "swap_leg_press");
  legGear(d, key, 1);
  if (d.az > .55) hand(1);
  if (rear) hand(-1);
  trunk(d);
  if (key !== "squat") head(d);
  leg(d, -1, key === "swap_leg_press");
  legGear(d, key, -1);
  if (d.az <= .55) hand(1);
  sharedGear(d, key);
  if (!rear) hand(-1);
  if (bar) barbell(d, key);
  if (key === "squat") head(d);
  return d;
}

export function guideArtwork(key: GuideKey) {
  return frames(draw(key, false), draw(key, true));
}
