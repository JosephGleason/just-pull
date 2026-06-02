import { calculatePlates, formatPlatesPerSide } from "../utils/plates";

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
