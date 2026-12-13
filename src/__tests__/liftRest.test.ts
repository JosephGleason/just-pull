import { defaultGym, withRest } from "../gymData";
import { readRest, liftRest } from "../liftRest";
import { positionAfterSet } from "../resume";

const profile = { rest_timer_compound: 65, rest_timer_accessory: 60 };
const bench = { type: "red" as const, key: "bench_4" };

test("a lift shares its timer across rep ranges and a replacement keeps its own", () => {
  const gym = withRest(withRest(defaultGym(), "bench_4", 125), "swap_db_bench_4", 0);
  expect(liftRest(gym, { ...bench, key: "bench_8" }, profile).seconds).toBe(125);
  expect(liftRest(gym, { ...bench, key: "incline_press_8" }, profile).seconds).toBe(65);
  expect(liftRest(gym, { key: "flies_12", type: "black" }, profile).seconds).toBe(60);
  const disabled = liftRest(gym, { ...bench, key: "swap_db_bench_8" }, profile);
  expect(disabled.seconds).toBe(0);
  expect(positionAfterSet({ index: 0, skipped: [], review: false }, false, 1, disabled.seconds).rest).toBeUndefined();
  expect(liftRest(withRest(gym, "bench_8"), bench, profile).seconds).toBe(65);
});

test("valid intervals, blank input, upper limits, and invalid device values", () => {
  expect(readRest("2", "05")).toBe(125);
  expect(readRest("0", "00")).toBe(0);
  expect(readRest("", "59")).toBe(59);
  expect(readRest("99", "59")).toBe(5999);
  expect(readRest("3", "")).toBe(180);
  for (const [min, sec] of [["", ""], ["100", "0"], ["1", "60"], ["-1", "2"], ["0", "1.5"], ["a", "1"]]) {
    expect(readRest(min, sec)).toBeNull();
  }
  for (const value of [NaN, Infinity, -1, 0.5, 6000]) expect(() => withRest(defaultGym(), bench.key, value)).toThrow();
  expect(() => withRest(defaultGym(), "__proto__", 15)).toThrow();
});
