import {
  layoffSeverityForDays,
  computeLayoffReturn,
  applyLayoffFactor,
} from "../layoffReturn";
import { MS_PER_DAY } from "../utils/date";

const TODAY = new Date("2026-06-10T12:00:00Z");
const todayMidnight = Date.UTC(2026, 5, 10);

// 'YYYY-MM-DD' string for n days before TODAY.
function daysAgo(n: number): string {
  return new Date(todayMidnight - n * MS_PER_DAY).toISOString().slice(0, 10);
}

describe("layoffSeverityForDays (evidence tiers)", () => {
  test("<3 weeks off → none (strength retained, neural)", () => {
    expect(layoffSeverityForDays(0)).toBe("none");
    expect(layoffSeverityForDays(13)).toBe("none");
    expect(layoffSeverityForDays(20)).toBe("none");
  });
  test("3–6 weeks off → moderate", () => {
    expect(layoffSeverityForDays(21)).toBe("moderate");
    expect(layoffSeverityForDays(30)).toBe("moderate");
    expect(layoffSeverityForDays(41)).toBe("moderate");
  });
  test("6+ weeks off → extended (treat as beginner)", () => {
    expect(layoffSeverityForDays(42)).toBe("extended");
    expect(layoffSeverityForDays(60)).toBe("extended");
    expect(layoffSeverityForDays(120)).toBe("extended");
  });
});

describe("computeLayoffReturn", () => {
  test("no history → inactive (new user, not a return)", () => {
    expect(computeLayoffReturn([], TODAY)).toMatchObject({ active: false, factor: 1 });
  });

  test("recent consistent training → inactive", () => {
    const r = computeLayoffReturn([daysAgo(10), daysAgo(7), daysAgo(4), daysAgo(1)], TODAY);
    expect(r.active).toBe(false);
    expect(r.factor).toBe(1);
  });

  test("away 14 days → inactive (under threshold)", () => {
    const r = computeLayoffReturn([daysAgo(14)], TODAY);
    expect(r.active).toBe(false);
  });

  test("away 25 days (not yet returned) → moderate, week 0, 80%", () => {
    const r = computeLayoffReturn([daysAgo(25)], TODAY);
    expect(r).toMatchObject({ active: true, severity: "moderate", weeksIn: 0, factor: 0.8 });
  });

  test("away 60 days (not yet returned) → extended, week 0, 60%", () => {
    const r = computeLayoffReturn([daysAgo(60)], TODAY);
    expect(r).toMatchObject({ active: true, severity: "extended", weeksIn: 0, factor: 0.6 });
  });

  test("resumed after 35-day gap, first session back 5 days ago → moderate week 0 (80%)", () => {
    const r = computeLayoffReturn([daysAgo(40), daysAgo(5)], TODAY);
    expect(r).toMatchObject({ active: true, severity: "moderate", weeksIn: 0, factor: 0.8 });
  });

  test("resumed after gap, return started 10 days ago → moderate week 1 (90%)", () => {
    const r = computeLayoffReturn([daysAgo(40), daysAgo(10)], TODAY);
    expect(r).toMatchObject({ active: true, severity: "moderate", weeksIn: 1, factor: 0.9 });
  });

  test("resumed after gap, return started 16 days ago → ramp complete, inactive", () => {
    const r = computeLayoffReturn([daysAgo(40), daysAgo(16)], TODAY);
    expect(r.active).toBe(false);
    expect(r.factor).toBe(1);
  });

  test("extended resume: 67-day gap, back 3 days ago → extended week 0 (60%)", () => {
    const r = computeLayoffReturn([daysAgo(70), daysAgo(3)], TODAY);
    expect(r).toMatchObject({ active: true, severity: "extended", weeksIn: 0, factor: 0.6 });
  });
});

describe("easing a weight", () => {
  // Stand-in for a bar that only moves in 5 lb steps.
  const fives = (raw: number) => Math.round(raw / 5) * 5;

  test("a barbell lift lands on a load the lifter can put on the bar", () => {
    // 135 at 73% is 98.55. The old 2.5 grid gave an unloadable 97.5.
    expect(applyLayoffFactor(135, 0.73, fives)).toBe(100);
  });

  test("easing never raises a weight", () => {
    expect(applyLayoffFactor(40, 0.6, () => 45)).toBe(40);
  });

  test("plates that cannot get near the weight leave the 2.5 grid in place", () => {
    expect(applyLayoffFactor(500, 0.73, () => null)).toBe(365);
  });

  test("other equipment keeps the 2.5 grid, and a full ramp changes nothing", () => {
    expect(applyLayoffFactor(25, 0.73)).toBe(17.5);
    expect(applyLayoffFactor(137, 1, fives)).toBe(137);
  });
});

describe("restarting the cycle after a break", () => {
  test("the first session back restarts the set build-up", () => {
    expect(computeLayoffReturn([daysAgo(25)], TODAY).restart).toBe(true);
    expect(computeLayoffReturn([daysAgo(200), daysAgo(107)], TODAY).restart).toBe(true);
  });

  test("a lifter who is training, or already back, keeps their place", () => {
    expect(computeLayoffReturn([], TODAY).restart).toBe(false);
    expect(computeLayoffReturn([daysAgo(20)], TODAY).restart).toBe(false);
    expect(computeLayoffReturn([daysAgo(40), daysAgo(5)], TODAY).restart).toBe(false);
    expect(computeLayoffReturn([daysAgo(40), daysAgo(16)], TODAY).restart).toBe(false);
  });
});
