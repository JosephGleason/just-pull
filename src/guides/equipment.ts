import type { GuideKey } from "./catalog";
import type { Point } from "./poses";
import { center, Drawing, hot, ink, light, metal, mid, shift, side, steel } from "./drawing";

function seat(d: Drawing, height = 38, back = false, incline = false) {
  d.rod([0, -23, 2], [0, 30, 2], 5);
  d.rod([0, 0, 2], [0, 0, height], 6);
  d.pad([0, -8, height], [0, 27, height]);
  if (back) d.pad([0, -12, height + 6], [0, incline ? -31 : -13, height + 78], 9);
}

function pulley(d: Drawing, point: Point, end: Point) {
  d.line(point, end, "#C8CCCA", 1.3);
  d.pivot(point, 4);
}

function station(d: Drawing, y: number, height = 180, x = 0) {
  d.rod([x, y, 2], [x, y, height], 5);
  d.line([x, y - 2, 2], [x, y + 7, 2], steel, 5);
  d.pad([x, y, 9], [x, y, 30], 10);
  for (const z of [9, 15, 21, 27]) d.line([x - 2, y - 3, z], [x + 2, y + 3, z], ink, 1.3);
}

export function background(d: Drawing, key: GuideKey) {
  const p = d.pose;
  const hand = p.hand, grip = center([hand[1], hand[2]]);
  const floor = key === "chinups" ? null : (["bench", "flies", "swap_db_bench", "incline_press", "swap_incline_db"].includes(key)
    ? [-98, 71] : [-37, 53]);
  if (floor) d.line([0, floor[0], 0], [0, floor[1], 0], "#474A48", 1.25);

  switch (key) {
    case "bench":
    case "flies":
    case "swap_db_bench":
    case "incline_press":
    case "swap_incline_db": {
      const tilt = p.shoulder[1] > 70;
      d.rod([0, -88, 3], [0, 25, 3], 5);
      d.rod([0, -78, 3], [0, -57, tilt ? 69 : 45], 5);
      d.rod([0, 12, 3], [0, 12, 44], 5);
      d.pad([0, -7, 46], [0, 21, 46], 9);
      d.pad([0, -8, 46], [0, tilt ? -80 : -88, tilt ? 87 : 46], 9);
      break;
    }
    case "chinups":
      d.rod([0, 15, 218], [0, 15, 235], 3);
      d.rod([-55, 15, 218], [55, 15, 218], 4);
      break;
    case "swap_pulldown":
    case "swap_machine_pulldown":
      seat(d);
      station(d, 61, 181);
      if (key === "swap_machine_pulldown") d.rod([-21, 63, 160], [21, 63, 160]);
      d.rod([0, 61, 181], [0, 12, 181]);
      d.rod([0, 57, 60], [0, 32, 60]);
      d.pad([-21, 32, 60], [21, 32, 60], 9);
      if (key === "swap_pulldown") {
        pulley(d, [0, 14, 178], grip);
        d.rod(shift(grip, -54, 0, 0), shift(grip, 54, 0, 0), 3.5, light);
      }
      break;
    case "swap_seated_row":
      seat(d, 16);
      station(d, 99, 97);
      d.pad([-24, 86, 14], [24, 86, 14], 9);
      pulley(d, [0, 96, 53], shift(grip, 0, 6, 0));
      d.rod(shift(grip, -10, 0, 0), shift(grip, 10, 0, 0));
      break;
    case "swap_machine_row":
    case "swap_reverse_deck":
      seat(d);
      d.rod([0, 58, 2], [0, 18, 90], 6);
      d.pad([0, 14, 73], [0, 14, 103], 8);
      if (key === "swap_reverse_deck") {
        d.rod([-19, 17, 144], [19, 17, 144]);
        d.rod([0, 58, 2], [0, 55, 144]);
        d.rod([0, 55, 144], [0, 17, 144]);
      } else {
        d.rod([-28, 54, 12], [28, 54, 12]);
        d.rod([0, 0, 2], [0, 58, 2]);
      }
      break;
    case "swap_machine_press":
    case "swap_incline_machine":
    case "swap_machine_ohp":
    case "swap_pec_deck":
    case "swap_tricep_machine":
    case "swap_machine_lateral":
      seat(d, 38, true, key === "swap_incline_machine");
      d.rod([0, -35, 3], [0, -35, 146], 6);
      if (key === "swap_pec_deck") {
        d.rod([0, -35, 146], [0, 11, 146]);
        d.rod([-14, 12, 146], [14, 12, 146]);
      } else if (key === "swap_machine_lateral") {
        d.rod([0, -35, 103], [0, -6, 103]);
        d.rod([-19, -6, 103], [19, -6, 103]);
      } else if (key === "swap_machine_ohp") d.rod([-32, -39, 134], [32, -39, 134]);
      else if (key === "swap_tricep_machine") d.rod([-25, -29, 143], [25, -29, 143]);
      else d.rod([-30, -33, 143], [30, -33, 143]);
      d.rod([0, -35, 3], [0, -12, 3]);
      break;
    case "swap_cable_curl":
      station(d, 72, 96);
      pulley(d, [0, 67, 8], grip);
      d.rod(shift(grip, -31, 0, 0), shift(grip, 31, 0, 0), 3, light);
      break;
    case "swap_pushdown": {
      station(d, 79, 192);
      d.rod([0, 79, 192], [0, 47, 192]);
      const apex = shift(grip, 0, 10, 19);
      pulley(d, [0, 47, 189], apex);
      for (const sign of [1, -1]) d.line(apex, side(hand, sign), light, 2.8);
      break;
    }
    case "swap_cable_fly":
    case "swap_rear_cable":
      for (const sign of [1, -1]) {
        const x = 96 * sign, y = key === "swap_cable_fly" ? -13 : 82;
        station(d, y, 177, x);
        pulley(d, [x, y, 169], side(hand, key === "swap_cable_fly" ? sign : -sign));
      }
      break;
    case "swap_cable_lateral":
      station(d, 15, 110, 49);
      pulley(d, [49, 15, 9], side(hand, -1));
      break;
    case "swap_leg_press":
      d.rod([0, -68, 3], [0, 98, 3], 6);
      d.rod([0, 85, 3], [0, 85, 92], 5);
      d.rod([-29, 85, 92], [29, 85, 92]);
      d.rod([0, -50, 4], [0, -39, 53], 7);
      d.pad([0, -65, 77], [0, -6, 25], 10);
      d.pad([0, -7, 25], [0, 17, 39], 9);
      break;
    case "calf_raise":
      station(d, 52, 186);
      d.pad([-25, 16, 4], [25, 16, 4], 10);
      break;
    case "swap_seated_calf":
      d.rod([0, 0, 2], [0, 77, 2]);
      d.rod([-20, 77, 5], [20, 77, 5]);
      seat(d, 47);
      d.pad([-23, 60, 4], [23, 60, 4], 9);
      break;
  }
}

export function legGear(d: Drawing, key: GuideKey, s: number) {
  if (key === "swap_seated_calf") {
    const pad = shift(side(d.pose.knee, s), 0, -6, 9);
    d.rod([s * 20, 77, 5], pad);
    d.pad(pad, shift(pad, 0, 11, 0), 9);
    d.rod(pad, side(d.pose.hand, s), 2.5);
  } else if (key === "swap_leg_press") {
    d.rod([s * 29, 12, 19], [s * 29, 102, 109], 5);
    const at = shift(d.pose.ankle, -d.pose.ankle[0] + s * 21, 14, 0);
    d.pad(shift(at, 0, -13, 13), shift(at, 0, 13, -13), 9);
    d.pivot(at, 5);
  }
}

function dumbbell(d: Drawing, at: Point, grip: "vertical" | "length" | "across") {
  const delta = (v: number): Point => grip === "vertical" ? [0, 0, v] :
    grip === "length" ? [0, v, 0] : [v, 0, 0];
  const place = (t: number) => shift(at, ...delta(t));
  d.line(place(12), place(-12), light, 2.9);
  for (const s of [1, -1]) {
    const start = place(s * 7), end = place(s * 13);
    const axis: Point = grip === "vertical" ? [6, 0, 0] : [0, 0, 6];
    const p = mid(start, end);
    d.rod(shift(p, ...axis), shift(p, -axis[0], 0, -axis[2]), 7, metal);
    d.oval(end, 2.2, 2.2, hot, ink, .8);
  }
}

export function barbell(d: Drawing, key: GuideKey) {
  const { hand } = d.pose;
  const end = (x: number): Point => [x, hand[1], hand[2]];
  const radius = key === "deadlift" ? 22 : key === "squat" ? 18 : 14;
  d.rod(end(87), end(-87), 3.1, light);
  for (const s of [1, -1]) {
    const p = end(s * 68);
    const width = radius * Math.max(.34, Math.sin(d.az));
    d.oval(shift(p, 4, 0, 0), width, radius, metal, ink, 1.7);
    d.oval(p, width, radius, "#2D3334", "#959B98", 1.4);
    d.oval(p, width * .72, radius * .72, "#242829", "#555C5D", 1.1);
    d.oval(p, width * .29, radius * .29, hot, ink, .9);
    d.rod(p, end(s * 88), 3.4, light);
  }
}

export function handGear(d: Drawing, key: GuideKey, s: number, hand: Point) {
  const grip = (vertical = true) => {
    const edge: Point = vertical ? [0, 0, 8] : [9, 0, 0];
    d.rod(shift(hand, ...edge), shift(hand, -edge[0], 0, -edge[2]), 3.3, "#BABDB8");
  };
  const lever = (base: Point, end: Point) => {
    d.rod(base, end, 4);
    d.pivot(base, 3.3);
  };
  const wrist = shift(hand, 0, 0, 6);
  switch (key) {
    case "swap_db_bench": case "swap_incline_db": case "swap_db_ohp": case "lat_raise":
      dumbbell(d, hand, "across"); break;
    case "swap_db_calf": case "swap_db_deadlift": case "flies": case "rear_delt_fly":
      dumbbell(d, hand, "length"); break;
    case "curls":
      dumbbell(d, hand, "across"); break;
    case "swap_hammer_curl":
      dumbbell(d, hand, hand[2] > 100 ? "vertical" : "length"); break;
    case "tricep_ext":
      if (s < 0) dumbbell(d, hand, "across"); break;
    case "swap_machine_row":
      lever([s * 28, 54, 12], wrist); grip(); break;
    case "swap_machine_pulldown":
      lever([s * 21, 63, 160], hand); grip(false); break;
    case "swap_machine_press": case "swap_incline_machine":
      lever([s * 30, -33, 143], hand); grip(false); break;
    case "swap_machine_ohp":
      lever([s * 32, -39, 134], hand); grip(false); break;
    case "swap_tricep_machine":
      lever([s * 25, -29, 143], hand); grip(false); break;
    case "swap_machine_lateral": {
      const elbow = side(d.pose.elbow!, s);
      const pad = shift(elbow, 4 * s, 0, -4);
      lever([s * 19, -6, 103], pad);
      d.pad(pad, shift(pad, 0, 11, 0));
      d.rod(pad, hand, 3); grip();
      break;
    }
    case "calf_raise": {
      const shoulder = center(d.pose.shoulder, s * 15);
      const pad = shift(shoulder, 0, 0, 10);
      d.rod(shift(pad, 0, 51, 0), pad);
      d.pad(shift(pad, 0, -9, 0), shift(pad, 0, 11, 0), 8);
      d.rod(pad, hand); grip();
      break;
    }
    case "swap_pec_deck":
      lever([s * 14, 12, 146], shift(hand, 0, 0, 6));
      d.pad(wrist, shift(hand, 0, 0, -22), 8); break;
    case "swap_reverse_deck":
      lever([s * 19, 17, 144], shift(hand, 0, 0, 9)); grip(); break;
    case "swap_pushdown": case "swap_seated_row": case "swap_leg_press":
    case "swap_cable_fly": case "swap_rear_cable":
      grip(); break;
    case "swap_cable_lateral":
      if (s < 0) grip(); break;
  }
  d.oval(hand, 4.2, 4.3, s === -1 ? "#EAC7A5" : "#BB987F", ink, .9);
}

export function sharedGear(d: Drawing, key: GuideKey) {
  const h = d.pose.hand;
  const p: Point = [0,h[1],h[2]];
  if (key === "swap_kb_deadlift") {
    d.oval(shift(p, 0, 0, -8), 9, 10, "none", light, 3.6);
    d.oval(shift(p, 0, 0, -20), 12, 12, metal, "#909690", 1.5);
    d.oval(shift(p, 0, 0, -20), 5, 5, hot, ink);
  } else if (key === "swap_goblet") {
    dumbbell(d, shift(p, 0, 0, -8), "vertical");
  }
}
