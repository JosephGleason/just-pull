import { calculatePlates, createPlateCalculator, formatPlatesPerSide, nearestLoad } from "../utils/plates";

describe("calculatePlates", () => {
  test("250lb resolves to 45,45,10,2.5 per side", () => {
    const { plates, error } = calculatePlates(250, "lb");
    expect(error).toBeNull();
    expect(plates.map((p) => p.weight)).toEqual([45, 45, 10, 2.5]);
  });

  test("bar-only weight returns error", () => {
    const { plates, error } = calculatePlates(45, "lb");
    expect(plates).toEqual([]);
    expect(error).toBe("Bar only");
  });
});

describe("formatPlatesPerSide", () => {
  test("lists plates heaviest-first, matching loading order", () => {
    const { plates } = calculatePlates(250, "lb");
    expect(formatPlatesPerSide(plates)).toBe("2×45 + 10 + 2.5");
  });

  test("365lb lists the 45s before the 25", () => {
    const { plates } = calculatePlates(365, "lb");
    // perSide = (365-45)/2 = 160 → 45,45,45,25
    expect(formatPlatesPerSide(plates)).toBe("3×45 + 25");
  });

  test("empty plates returns empty string", () => {
    expect(formatPlatesPerSide([])).toBe("");
  });
});

describe("nearestLoad", () => {
  // The rack saved on the reporting lifter's account: nothing under 2.5 lb.
  const calculate = createPlateCalculator({ bar: 45, plates: [
    { weight: 45, pairs: 8 }, { weight: 35, pairs: 2 }, { weight: 25, pairs: 2 }, { weight: 12.5, pairs: 2 },
    { weight: 10, pairs: 2 }, { weight: 5, pairs: 4 }, { weight: 2.5, pairs: 4 },
    { weight: 1.25, pairs: 0 }, { weight: 0.5, pairs: 0 },
  ] }, "lb");

  it("moves a load the plates cannot make to the closest one they can", () => {
    // One plate goes on each end, so 2.5 lb plates change the bar by 5 lb.
    expect(calculate(97.5).available).toBe(false);
    expect(nearestLoad(calculate, 98.55)).toBe(100);
    expect(nearestLoad(calculate, 96)).toBe(95);
  });

  it("prefers the lighter load when two are equally close", () => {
    expect(nearestLoad(calculate, 97.5)).toBe(95);
  });

  it("keeps a load the plates already make and never goes below the bar", () => {
    expect(nearestLoad(calculate, 95)).toBe(95);
    expect(nearestLoad(calculate, 39)).toBe(45);
  });

  it("leaves a weight past the whole rack alone", () => {
    const small = createPlateCalculator({ bar: 45, plates: [{ weight: 45, pairs: 1 }] }, "lb");
    expect(nearestLoad(small, 300)).toBeNull();
    expect(nearestLoad(small, 100)).toBe(135);
  });

  it("keeps 97.5 once the rack has a pair of 1.25 lb plates", () => {
    const fine = createPlateCalculator({ bar: 45, plates: [
      { weight: 25, pairs: 2 }, { weight: 2.5, pairs: 2 }, { weight: 1.25, pairs: 1 },
    ] }, "lb");
    expect(nearestLoad(fine, 97.5)).toBe(97.5);
  });
});
