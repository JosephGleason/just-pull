import { PROGRAM } from "../program";
import { alternatives, changeMovement } from "../swaps";
import { canUsePair, eachWeight, pairedLift, pairLabel, readLoadInput, readReps, setLabel } from "../setEntry";
import { measures } from "../measures";

const allLifts = PROGRAM.flatMap(day => day.exercises.map(ex => ({ ...ex, sets: [] })));
const bench = allLifts.find(l => l.key === "bench_4")!;

test("a typed number can go outside the button increments without changing the planned target", () => {
  expect(readLoadInput("32", false)).toBe(32);
  expect(readLoadInput("0", false)).toBe(0);
  expect(readLoadInput("0,00", false)).toBe(0);
  expect(readLoadInput(" 13,25 ", false)).toBe(13.25);
  expect(readLoadInput(".5", false)).toBe(.5);
  expect(readReps("0")).toBe(0);
  expect(readReps(" 12 ")).toBe(12);
  for (const s of ["", "-", "-10", "NaN", "1e2", "0.1.5", "1,333", "99999", "10kg", " "]) {
    expect(readLoadInput(s, false)).toBeNull();
    expect(readLoadInput(s, true)).toBeNull();
    expect(readReps(s)).toBeNull();
  }
  expect(readReps("1.5")).toBeNull();
});

test("two dumbbells use one combined load, single dumbbell and cable movements stay single", () => {
  const pairKeys = new Set<string>();
  for (const ex of allLifts) {
    for (const option of alternatives(ex)) {
      const substitute = changeMovement(ex, { key: option.key, weight: 50 })!;
      expect(pairedLift(substitute)).toBe(option.equipment === "Dumbbells");
      expect(canUsePair(substitute)).toBe(option.equipment === "Dumbbells");
      if (pairedLift(substitute)) pairKeys.add(substitute.name);
    }
    expect(pairedLift(ex)).toBe(false);
  }
  expect(pairKeys.size).toBe(6);
  expect(canUsePair(bench)).toBe(false);
  expect(canUsePair(allLifts.find(l => l.key === "curls_12")!)).toBe(true);
  const db = changeMovement(bench, { key: "swap_db_bench_4", weight: readLoadInput("35", true)! })!;
  expect(db.startingWeight).toBe(70);
  expect(pairLabel(70, "lb")).toBe("35 lb each · 70 lb total");
  expect(setLabel(db, 70, "lb", 8)).toBe("2 × 35 lb · 8 reps");
  expect(readLoadInput("1500.01", true)).toBeNull();
  expect(readLoadInput("20,25", true)).toBe(40.5);
  expect(readLoadInput("15.875", true)).toBe(31.75);
});

test("per-hand edits and unit changes preserve the original total down to an odd hundredth", () => {
  const format = measures("lb", "kg");
  for (let i = 1; i <= 250; i++) {
    const total = i * 1.25;
    const metric = format.display(total);
    const each = eachWeight(metric);
    const roundtrip = readLoadInput(String(each), true);
    expect(roundtrip).toBe(metric);
    expect(format.store(roundtrip!, total)).toBe(total);
  }
});
