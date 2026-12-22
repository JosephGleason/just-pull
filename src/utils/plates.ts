import type { Units } from "../types";

export interface PlateInfo {
  weight: number;
  color: string;
}

export const LB_PLATES = [45, 35, 25, 10, 5, 2.5];
export const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export const LB_PLATE_COLORS: Record<number, string> = {
  45: "#E85454",
  35: "#4A8FE8",
  25: "#5BD488",
  10: "#E8A838",
  5: "#F2F0EB",
  2.5: "#8A897F",
};

export const KG_PLATE_COLORS: Record<number, string> = {
  25: "#E85454",
  20: "#4A8FE8",
  15: "#E8A838",
  10: "#5BD488",
  5: "#F2F0EB",
  2.5: "#8A897F",
  1.25: "#4D4A44",
};

export interface Rack {
  bar: number;
  plates: { weight: number; pairs: number }[];
}

export const MAX_PAIRS = 20;
export const MAX_SIZES = 16;
export const MAX_PIECE_WEIGHT = 200;

// Start with a standard rack, plus optional smaller plates within easy reach.
// The count is pairs, since one plate goes on each end of the bar.
export function defaultRack(units: Units): Rack {
  const metric = units === "kg";
  const common = metric ? KG_PLATES : LB_PLATES;
  return {
    bar: metric ? 20 : 45,
    plates: [...common, ...(metric ? [0.5, 0.25] : [1.25, 0.5])].map((weight, i) => ({
      weight, pairs: i === 0 ? 8 : i < common.length ? 2 : 0,
    })),
  };
}

function validPiece(value: number) {
  return Number.isFinite(value) && value > 0 && value <= MAX_PIECE_WEIGHT &&
    Math.round(value * 100) / 100 === value;
}

export function isRack(value: Rack | undefined): value is Rack {
  return !!value && validPiece(value.bar) && Array.isArray(value.plates) &&
    value.plates.length <= MAX_SIZES && value.plates.every(p => p && validPiece(p.weight) &&
      Number.isInteger(p.pairs) && p.pairs >= 0 && p.pairs <= MAX_PAIRS) &&
    new Set(value.plates.map(p => p.weight)).size === value.plates.length;
}

export const MAX_LOAD = 3000;

export function readWeight(value: string, max = MAX_LOAD): number | null {
  const text = value.trim().replace(",", ".");
  if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(text)) return null;
  const weight = Number(text);
  return weight > 0 && weight <= max ? weight : null;
}

export interface PlatePlan {
  available: boolean;
  plates: PlateInfo[];
  lower: number | null;
  higher: number | null;
  error: string | null;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

// Work in hundredths to support fractional plates. A greedy choice can strand
// an unusable remainder (e.g. 15 for a 20 side with two 10s and no 5).
// Build the reachable loads once per rack. Each cell keeps the fewest pairs,
// preferring heavier plates on ties. Lookups during a workout use this table.
export function createPlateCalculator(rack: Rack, units: Units) {
  if (!isRack(rack)) throw new Error("Invalid rack");
  const colors = units === "kg" ? KG_PLATE_COLORS : LB_PLATE_COLORS;
  const sizes = rack.plates.filter(p => p.pairs > 0).sort((a, b) => a.weight - b.weight);
  const ticks = sizes.map(p => Math.round(p.weight * 100));
  const step = ticks.reduce(gcd, 0) || 1;
  const amounts = ticks.map(t => t / step);
  const bar = Math.round(rack.bar * 100);
  const capacity = Math.min(
    sizes.reduce((total, p, i) => total + p.pairs * amounts[i], 0),
    Math.floor((MAX_LOAD * 100 - bar) / (2 * step))
  );
  const unreachable = 65535;
  const best = new Uint16Array(capacity + 1).fill(unreachable);
  best[0] = 0;
  const counts = sizes.map(({ pairs }, i) => {
    const used = new Uint8Array(capacity + 1);
    // Split each stock into groups of 1, 2, 4, ... so a large rack needs
    // only a handful of passes. Descending totals use each group at most once.
    for (let group = 1; pairs > 0; group *= 2) {
      const n = Math.min(group, pairs);
      pairs -= n;
      const add = amounts[i] * n;
      for (let sum = capacity; sum >= add; sum--) {
        const from = sum - add;
        if (best[from] === unreachable) continue;
        const candidate = best[from] + n;
        if (candidate < best[sum] || (candidate === best[sum] && used[from] + n > used[sum])) {
          best[sum] = candidate;
          used[sum] = used[from] + n;
        }
      }
    }
    return used;
  });
  const loads: number[] = [];
  for (let i = 0; i <= capacity; i++) {
    if (best[i] !== unreachable) loads.push((bar + 2 * step * i) / 100);
  }

  return (weight: number): PlatePlan => {
    if (!Number.isFinite(weight) || weight < 0) {
      return { available: false, plates: [], lower: null, higher: null, error: "Invalid load" };
    }
    let lo = 0;
    let hi = loads.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (loads[mid] < weight) lo = mid + 1;
      else hi = mid;
    }
    const available = loads[lo] === weight;
    const lower = loads[lo - 1] ?? null;
    const higher = loads[available ? lo + 1 : lo] ?? null;
    const plates: PlateInfo[] = [];
    if (available) {
      let remaining = (Math.round(weight * 100) - bar) / (2 * step);
      for (let i = sizes.length - 1; i >= 0; i--) {
        const count = counts[i][remaining];
        const size = sizes[i].weight;
        for (let n = 0; n < count; n++) {
          plates.push({ weight: size, color: colors[size] ?? "#C899FF" });
        }
        remaining -= count * amounts[i];
      }
    }
    const error = available ? (plates.length ? null : "Bar only")
      : weight < rack.bar ? "Below bar weight" : "Unavailable with these plates";
    return { available, plates, lower, higher, error };
  };
}

export type PlateCalculatorFn = ReturnType<typeof createPlateCalculator>;

// The closest load this bar and these plates can make. A tie goes to the
// lighter one. Plates go on in pairs, so 2.5s move the bar 5 at a time.
// Null when the weight is past everything in the rack: a short plate list
// should show as missing plates, never as a much lighter target.
export function nearestLoad(calculate: PlateCalculatorFn, weight: number): number | null {
  const { available, lower, higher } = calculate(weight);
  if (available) return weight;
  if (higher == null) return null;
  if (lower == null) return higher; // Lighter than the empty bar.
  return higher - weight < weight - lower ? higher : lower;
}

export function calculatePlates(weight: number, units: Units, rack = defaultRack(units)): PlatePlan {
  return createPlateCalculator(rack, units)(weight);
}

export function formatPlatesPerSide(plates: PlateInfo[]): string {
  if (plates.length === 0) return "";
  // `plates` arrives in heaviest-first loading order.  Aggregate
  // consecutive equal weights while iterating so the displayed order matches
  // how the bar is actually loaded.  (Object.entries() would re-sort numeric
  // keys ascending and shove fractional plates to the end — see plates.test.)
  const groups: { weight: number; count: number }[] = [];
  for (const p of plates) {
    const last = groups[groups.length - 1];
    if (last && last.weight === p.weight) {
      last.count++;
    } else {
      groups.push({ weight: p.weight, count: 1 });
    }
  }
  return groups
    .map(({ weight, count }) => (count > 1 ? `${count}×${weight}` : `${weight}`))
    .join(" + ");
}
