import { generateWarmupSets } from "../hooks/useWarmup";
import {
  createPlateCalculator, defaultRack, formatPlatesPerSide, isRack, MAX_PAIRS, readWeight, type Rack,
} from "../utils/plates";

function rack(bar: number, ...items: [number, number][]): Rack {
  return { bar, plates: items.map(([weight, pairs]) => ({ weight, pairs })) };
}

test("187.5 without microplates offers 185 or 190 and a single 1.25 pair makes it exact", () => {
  const setup = defaultRack("lb");
  const standard = createPlateCalculator(setup, "lb");
  expect(standard(187.5)).toMatchObject({ available: false, lower: 185, higher: 190, plates: [] });
  expect(formatPlatesPerSide(standard(185).plates)).toBe("45 + 25");
  setup.plates.find(p => p.weight === 1.25)!.pairs = 1;
  const plan = createPlateCalculator(setup, "lb")(187.5);
  expect(plan).toMatchObject({ available: true, lower: 185, higher: 190 });
  expect(formatPlatesPerSide(plan.plates)).toBe("45 + 25 + 1.25");
});

test("respects finite stock, missing sizes and nonstandard bars including at both ends", () => {
  const plan = createPlateCalculator(rack(15, [15, 1], [10, 2], [5, 0]), "kg");
  expect(plan(55).plates.map(p => p.weight)).toEqual([10, 10]);
  expect(plan(75)).toMatchObject({ available: false, lower: 65, higher: 85 });
  expect(plan(86)).toMatchObject({ available: false, lower: 85, higher: null });
  expect(plan(15)).toMatchObject({ available: true, lower: null, higher: 35, plates: [] });
  expect(plan(10)).toMatchObject({ available: false, lower: null, higher: 15 });
  const bar = createPlateCalculator(rack(35), "lb");
  expect(bar(35)).toMatchObject({ available: true, lower: null, higher: null });
  expect(bar(45)).toMatchObject({ available: false, lower: 35, higher: null });
});

test("handles decimal plates exactly, with no silent rounding of the requested weight", () => {
  const plan = createPlateCalculator(rack(7.5, [0.1, 3], [0.25, 1], [0.05, 1]), "kg");
  expect(formatPlatesPerSide(plan(8.1).plates)).toBe("0.25 + 0.05");
  expect(plan(8.101)).toMatchObject({ available: false, lower: 8.1, higher: 8.2 });
  expect(plan(7.6).available).toBe(true);
  expect(plan(NaN).available).toBe(false);
});

test("all reachable loads match an independent enumeration, including pair counts and nearest choices", () => {
  const setup = rack(12.5, [3, 5], [4.5, 1], [6, 3], [10, 2], [1.25, 4]);
  const possible = new Map<number, number>();
  function visit(i: number, sum: number, count: number) {
    if (i === setup.plates.length) {
      possible.set(sum, Math.min(possible.get(sum) ?? Infinity, count));
      return;
    }
    const { weight, pairs } = setup.plates[i];
    for (let n = 0; n <= pairs; n++) visit(i + 1, sum + weight * n * 2, count + n);
  }
  visit(0, setup.bar, 0);
  const loads = [...possible.keys()].sort((a, b) => a - b);
  const plan = createPlateCalculator(setup, "kg");
  for (let w = 0; w < 150; w += 0.25) {
    const { plates, lower, higher, available } = plan(w);
    expect(available).toBe(possible.has(w));
    expect(lower).toBe(loads.filter(x => x < w).pop() ?? null);
    expect(higher).toBe(loads.find(x => x > w) ?? null);
    if (!available) continue;
    expect(plates).toHaveLength(possible.get(w)!);
    expect(plates.reduce((sum, p) => sum + p.weight * 2, setup.bar)).toBe(w);
    for (const size of setup.plates) {
      expect(plates.filter(p => p.weight === size.weight).length).toBeLessThanOrEqual(size.pairs);
    }
  }
});

test("invalid quantities and malformed text cannot create an impossible rack", () => {
  expect(isRack(rack(0))).toBe(false);
  expect(isRack(rack(20, [2.5, MAX_PAIRS + 1]))).toBe(false);
  expect(isRack(rack(20, [2.5, 1], [2.5, 2]))).toBe(false);
  expect(isRack(rack(20, [0.005, 1]))).toBe(false);
  expect(isRack(rack(20, [5, -1]))).toBe(false);
  expect(isRack(rack(20, [0, 1]))).toBe(false);
  expect(readWeight("1,25")).toBe(1.25);
  expect(readWeight(".25")).toBe(0.25);
  for (const bad of ["", "-1", "0", "1e2", "0.001", "3,2.4", "123abc", "3001"]) {
    expect(readWeight(bad)).toBeNull();
  }
});

test("custom warmups are loadable, strictly increasing, and below the working set", () => {
  const setup = rack(15, [20, 1], [10, 2], [2.5, 1]);
  const calculate = createPlateCalculator(setup, "kg");
  for (const weight of [16, 35, 40, 55, 80, 99, 100, 150]) {
    const warmups = generateWarmupSets(weight, setup.bar, calculate);
    expect(warmups[0].weight).toBe(15);
    for (let i = 0; i < warmups.length; i++) {
      expect(calculate(warmups[i].weight).available).toBe(true);
      expect(warmups[i].weight).toBeLessThan(weight);
      if (i) expect(warmups[i].weight).toBeGreaterThan(warmups[i - 1].weight);
    }
  }
});
