import { center, Drawing, hot, ink, mid, n, rad, shift, side, chalk } from "./drawing";
import type { Point } from "./poses";

const skin = "#DEC0A0", shade = "#B08A72", far = "#A58773";
const shorts = "#3E484F";

function segment(d: Drawing, a: Point, b: Point, start: number, end: number,
  color: string, shadow: string, bulk: number) {
  d.along(a, b, start, len => {
    const m = n(len * .4), late = n(len * .8);
    const outer = n(Math.max(start, end) + bulk);
    d.path(`M-${start} 0 Q0 -${n(start * 1.68)} ${start} 0
      C${outer} ${m} ${n(end * .9)} ${late} ${end} ${len}
      Q0 ${n(len + end * 1.6)} -${end} ${len}
      C-${end} ${late} -${outer} ${m} -${start} 0Z`, color, ink, 1.4);
    d.path(`M-${n(start * .95)} 0 Q-${n(start * .48)} ${m} 0 ${m}
      Q-${n(end * .6)} ${late} -${n(end * .45)} ${len} L-${n(end * .92)} ${len}
      C-${end} ${late} -${n(outer * .91)} ${m} -${n(start * .95)} 0Z`, shadow);
  });
}

function foot(d: Drawing, a: Point, s: number, press: boolean) {
  const { heel = 0 } = d.pose;
  const pitch = press ? 45 : -Math.asin(heel / 18) / rad;
  const point = (length: number, height: number) => shift(a, s * length * .09,
    length * Math.cos(pitch * rad) - height * Math.sin(pitch * rad),
    length * Math.sin(pitch * rad) + height * Math.cos(pitch * rad));
  const path = (pairs: [number, number][]) => pairs.map(([l, h]) => d.xy(point(l, h), 2)).join(" L");
  const back = point(-4, -4), toe = point(18, -5);
  d.line(back, toe, ink, 9);
  d.line(back, toe, "#4C5255", 6.5);
  d.path("M" + path([[-6, -6], [-5, 2], [3, 3], [11, -2], [20, -4], [21, -7], [-6, -7]]) + "Z", "#343C3E", ink, 1);
  d.line(point(-5, -7), point(20, -7), chalk, 2.2);
  d.line(point(2, -4), point(7, -1), hot, 1.8);
}

export function leg(d: Drawing, s: number, press: boolean) {
  const p = d.pose;
  const hip = center(p.hip, 9 * s);
  const knee = side(s === 1 && p.farKnee ? p.farKnee : p.knee, s);
  const ankle = side(s === 1 && p.farAnkle ? p.farAnkle : p.ankle, s);
  const near = s === -1 || d.az < 0.53;
  const flesh = near ? skin : far;
  segment(d, knee, ankle, 5.1, 3.6, flesh, near ? shade : "#836756", 3.6);
  d.line(mid(knee, ankle, .78), ankle, "#343B3F", 8.8);
  d.line(shift(mid(knee, ankle, .80), -2.9, 0, 0), shift(mid(knee, ankle, .80), 2.9, 0, 0), chalk, 1.7);
  foot(d, ankle, s, press);
  segment(d, hip, knee, 9.7, 5.6, flesh, near ? shade : "#896C59", 3.2);
  const hem = mid(hip, knee, .62);
  segment(d, hip, hem, 10.5, 9, near ? shorts : "#282F33", "#20282C", 2);
  d.line(shift(hip, s * 6, 0, 0), shift(hem, s * 6, 0, 0), near ? "#758083" : "#555D5E", 1.6);
}

export function arm(d: Drawing, s: number) {
  const p = d.pose;
  const hand = side(s === 1 && p.farHand ? p.farHand : p.hand, s);
  const shoulder = center(p.shoulder, 18 * s);
  const bent = s === 1 && p.farHand ? p.farElbow : p.elbow;
  const elbow = bent ? side(bent, s) : mid(shoulder, hand, .5);
  const near = s === -1 || d.az < .55 || d.az > 2.55;
  const flesh = near ? skin : far;
  const shadow = near ? shade : "#876B59";
  segment(d, shoulder, elbow, 6.8, 4.6, flesh, shadow, 2);
  d.oval(shoulder, 6.7, 6.6, flesh);
  d.oval(shift(shoulder, 0, 0, 2.6), 4.8, 2.6, near ? "#EBD1B7" : "#B9977B");
  segment(d, elbow, hand, 4.7, 3.4, flesh, shadow, 2.6);
  d.oval(elbow, 4.2, 4.2, flesh);
  d.line(mid(elbow, hand, .75), mid(elbow, hand, .82), "#292D2D", 8.1);
  d.oval(hand, 4.6, 5.1, flesh, ink, 1);
  return hand;
}

export function trunk(d: Drawing) {
  const p = d.pose, shoulder = center(p.shoulder), hip = center(p.hip);
  const half = n(12 + 7 * Math.abs(Math.cos(d.az)));
  const waist = n(10 + 3 * Math.abs(Math.cos(d.az)));
  d.oval(hip, half, 11.7, shorts, ink, 1.3);
  d.along(shoulder, hip, half, len => {
    const chest = n(.31 * len), ribs = n(.68 * len), belt = n(.97 * len);
    d.path(`M-${half} 0 Q0 -13 ${half} 0 Q${n(half+2)} ${chest} ${waist} ${ribs}
      L${n(waist+1)} ${belt} Q0 ${n(belt+6)} -${n(waist+1)} ${belt}
      L-${waist} ${ribs} Q-${n(half+2)} ${chest} -${half} 0Z`, hot, ink, 1.4);
    d.path(`M-${half} 0 Q-${n(half*.5)} ${chest} 0 ${chest} L-6 ${ribs} L-5 ${belt}
      L-${waist} ${belt} L-${waist} ${ribs} Q-${n(half+1)} ${chest} -${half} 0Z`, "#B83D1B");
    d.path(`M3 1 L${n(half-2)} 2 L${n(half-4)} 10 L5 15Z`, "#FF8652");
    d.path(`M-${waist} ${n(belt-3)} Q0 ${belt} ${waist} ${n(belt-3)}`, "none", "#282D2E", 3.2);
  });
}

export function head(d: Drawing) {
  const p = d.pose;
  const pitch = p.face == null ? Math.atan2(p.shoulder[0]-p.hip[0], p.shoulder[1]-p.hip[1]) : p.face * rad;
  const shoulder = center(p.shoulder);
  const skull = shift(shoulder, 0, 19 * Math.sin(pitch), 19 * Math.cos(pitch));
  d.line(shoulder, skull, "#312722", 11.5);
  d.line(shoulder, skull, shade, 9.5);
  const [x,y] = d.xy(skull, 13);
  const angle = n(Math.atan2(Math.sin(pitch) * Math.sin(d.az), Math.cos(pitch)) / rad);
  d.add(`<g transform="translate(${x} ${y}) rotate(${angle})">`);
  d.path("M-8 -3 Q-7 -11 1 -10 Q9 -9 9 -2 L9 0 L11 3 L9 4 L8 9 Q6 12 1 10 L-5 7 Q-9 4 -8 -3Z", skin, ink, 1.3);
  d.path("M-7 -1 L1 -2 L2 6 L8 8 Q7 12 2 10 L-6 6Z", shade);
  const back = d.az > 2.35;
  d.path(back ? "M-8 7 Q-13 -9 -3 -11 Q10 -14 10 -4 L6 6 L0 9Z" :
    "M-7 6 Q-11 0 -9 -7 Q-6 -14 2 -12 L8 -13 L10 -8 L8 -5 L2 -6 L0 0 L-3 2 L-4 6Z",
    "#343838", ink, 1.2);
  if (!back) {
    d.path("M-1 3 Q-4 -1 -1 -1 L1 0 L1 3Z", skin);
    d.path("M5 -1 l2 0", "none", "#343332", 1.35);
  }
  d.add("</g>");
}
