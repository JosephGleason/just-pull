import type { Point, Pose, Side } from "./poses";

export const ink = "#101211";
export const steel = "#686D6E";
export const light = "#B2B6B5";
export const metal = "#373D3F";
export const hot = "#FF632E";
export const chalk = "#EEE9DD";
export const rad = Math.PI / 180;
export const n = (v: number) => Math.round(v * 100) / 100;
export const center = (p: Side, x = 0): Point => [x, ...p];
export const side = (p: Point, sign: number): Point => [p[0] * sign, p[1], p[2]];
export const mid = (a: Point, b: Point, t = .5): Point =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shift = (p: Point, x: number, y: number, z: number): Point => [p[0] + x, p[1] + y, p[2] + z];

// Orthographic projection. Both frames share the same bounds, derived from
// the entire rig including any moving weights, footwear and equipment.
export class Drawing {
  readonly az: number;
  readonly el: number;
  readonly mark: Side[] = [];
  private readonly shapes: string[] = [];

  constructor(readonly pose: Pose) {
    this.az = pose.view[0] * rad;
    this.el = pose.view[1] * rad;
  }

  xy([x, y, z]: Point, margin = 0): Side {
    const a = n(x * Math.cos(this.az) + y * Math.sin(this.az));
    const b = n((y * Math.cos(this.az) - x * Math.sin(this.az)) * Math.sin(this.el) - z * Math.cos(this.el));
    this.mark.push([a - margin, b - margin], [a + margin, b + margin]);
    return [a, b];
  }

  add(shape: string) {
    this.shapes.push(shape);
  }

  path(d: string, fill: string, stroke = "none", width = 1) {
    this.add(`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`);
  }

  line(a: Point, b: Point, color: string, width: number) {
    this.path(`M${this.xy(a, width / 2)} L${this.xy(b, width / 2)}`, "none", color, width);
  }

  rod(a: Point, b: Point, width = 4, color = steel) {
    this.line(a, b, ink, width + 1.8);
    this.line(a, b, color, width);
    if (width >= 3) this.line(shift(a, 0, 0, width * .25), shift(b, 0, 0, width * .25), light, .65);
  }

  oval(p: Point, rx: number, ry: number, color: string, stroke = "none", thickness = 1) {
    const [x, y] = this.xy(p, Math.max(rx, ry));
    this.add(`<ellipse cx="${x}" cy="${y}" rx="${n(rx)}" ry="${n(ry)}" fill="${color}" stroke="${stroke}" stroke-width="${thickness}"/>`);
  }

  pivot(p: Point, r = 3) {
    this.oval(p, r, r, light, ink);
    this.oval(p, 1.3, 1.3, ink);
  }

  pad(a: Point, b: Point, width = 8) {
    this.line(a, b, ink, width + 3);
    this.line(a, b, "#818581", width + 1);
    this.line(a, b, "#343A3B", width);
  }

  // Draw paths in local coordinates along a segment, from (0,0) to (0,length).
  along(a: Point, b: Point, margin: number, paint: (length: number) => void) {
    const [x1, y1] = this.xy(a, margin);
    const [x2, y2] = this.xy(b, margin);
    const angle = n(Math.atan2(y1 - y2, x1 - x2) / rad + 90);
    this.add(`<g transform="translate(${x1} ${y1}) rotate(${angle})">`);
    paint(n(Math.hypot(x2 - x1, y2 - y1)));
    this.add("</g>");
  }

  get art() { return this.shapes.join(""); }
}

export function frames(first: Drawing, second: Drawing) {
  const points = first.mark.concat(second.mark);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const w = Math.max(...xs) - minX, h = Math.max(...ys) - minY;
  const view = [minX - 5, minY - 5, w + 10, h + 10].map(n).join(" ");
  return [first, second].map(d =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${d.art}</svg>`);
}
