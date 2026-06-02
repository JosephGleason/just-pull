import { lerpPath, getRegionPath, FRONT_REGIONS } from "../components/body/paths";

describe("lerpPath", () => {
  test("interpolates numbers when token counts match", () => {
    expect(lerpPath("M 0 0", "M 10 10", 0.5)).toBe("M 5.0 5.0");
  });

  test("snaps toward the target when token counts differ", () => {
    // Two valid but structurally different paths cannot be number-lerped, so
    // it must snap: source below midpoint, target at/above midpoint — NOT
    // silently freeze on the source forever.
    const a = "M 0 0 L 10 10";
    const b = "M 0 0 L 10 10 L 20 20";
    expect(lerpPath(a, b, 0.2)).toBe(a);
    expect(lerpPath(a, b, 0.8)).toBe(b);
  });
});

describe("getRegionPath core widening", () => {
  const core = FRONT_REGIONS.find((r) => r.id === "core")!;

  test("core reaches the fat silhouette at 30% body fat", () => {
    // The core `fat` variant has more bezier points than `base`; the old
    // lerpPath froze the torso at the base shape for all BF > 20% (returned
    // `a`). At max BF (bfT=1) with no muscle, the result must be the fat path.
    expect(getRegionPath(core, 30, 0)).toBe(core.fat);
  });
});
