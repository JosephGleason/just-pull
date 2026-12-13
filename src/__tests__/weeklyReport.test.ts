import { localDay, workoutDay } from "../utils/date";
import { weekStart, weeklyReport } from "../weeklyReport";
import type { ExerciseLog, SetLog, WorkoutLogInput } from "../types";

const good = (weight: number, reps = 4): SetLog => ({ reps, weight, is_amrap: false, is_pr: false });
const bench = (...sets: SetLog[]): ExerciseLog => ({ name: "Bench", key: "bench_4", type: "red", reps: 4, sets });
function row(date: string, ...exercises: ExerciseLog[]): WorkoutLogInput {
  return { id: date, date, day: 2, week: 3, cycle: 1, completed_at: null, exercises };
}

describe("local calendar", () => {
  it("uses the device's calendar date for a local Sunday night, and keeps old data untouched", () => {
    const sunday = new Date(2026, 11, 13, 23, 59, 59);
    const instant = sunday.toISOString();
    const old = { date: instant.slice(0, 10), completed_at: instant };
    expect(localDay(sunday)).toBe("2026-12-13");
    expect(workoutDay(old)).toBe("2026-12-13");
    expect(old.date).toBe(instant.slice(0, 10));
    expect(workoutDay({ ...old, date: "2026-10-01" })).toBe("2026-10-01");
    expect(workoutDay({ date: "2026-12-13", completed_at: null })).toBe("2026-12-13");
    expect(workoutDay({ date: "2026-12-13", completed_at: "bad data" })).toBe("2026-12-13");
  });

  it.each([
    ["2026-12-13", "2026-12-07"], ["2026-12-14", "2026-12-14"],
    ["2026-01-01", "2025-12-29"], ["2024-02-29", "2024-02-26"],
    ["2026-03-08", "2026-03-02"], ["2026-11-01", "2026-10-26"],
  ])("finds Monday for %s", (day, monday) => {
    expect(weekStart(day)).toBe(monday);
  });
});

describe("weekly report", () => {
  const history = [
    row("2026-12-09", bench(good(105), good(110), { ...good(130, 2), failed: true })),
    row("2026-12-02", bench(good(100))),
    row("2026-12-11", bench(good(120))),
    row("2026-12-07", bench(good(90))),
    row("2026-12-07", { ...bench(good(0, 8)), name: "Chinups", key: "chinups_8", reps: 8 }),
    row("2026-12-06", bench(good(115))),
    row("2026-12-08", bench()),
  ];
  it("compares Monday–Wednesday to the same time last week, without future or empty rows", () => {
    const report = weeklyReport(history, "2026-12-09");
    expect(report).toMatchObject({ start: "2026-12-07", end: "2026-12-13", through: "2026-12-09",
      current: { sessions: 3, sets: 5, reps: 22, volume: 1480 },
      previous: { sessions: 1, volume: 400 }, goal: 5, canGoBack: true });
    expect(report.current.days.size).toBe(2);
    expect(report.days.filter(d => d.future)).toHaveLength(4);
    expect(report.strength).toContainEqual({ name: "Bench", key: "bench_4", reps: 4, weight: 110, delta: 10 });
    expect(report.strength).toContainEqual({ name: "Chinups", key: "chinups_8", reps: 8, weight: 0, delta: null });
  });

  it("includes the whole selected prior week and stops at the earliest workout", () => {
    const report = weeklyReport(history, "2026-12-09", 1);
    expect(report).toMatchObject({ start: "2026-11-30", through: "2026-12-06",
      current: { sessions: 2, volume: 860 }, canGoBack: false });
    expect(report.days.every(d => !d.future)).toBe(true);
    expect(weeklyReport(history, "2026-12-09", -1).start).toBe("2026-12-07");
  });

  it("keeps rep ranges separate and never compares accessories or under-rep sets", () => {
    const report = weeklyReport([
      row("2026-12-01", { ...bench(good(70, 8)), key: "bench_8", reps: 8 }),
      row("2026-12-08", bench(good(100), good(120, 3)),
        { ...bench(good(30, 12)), type: "black", key: "curls_12", reps: 12 }),
    ], "2026-12-13");
    expect(report.strength).toEqual([{ name: "Bench", key: "bench_4", reps: 4, weight: 100, delta: null }]);
  });

  it("tracks a drop, a tie, fractional weights and one star per lift", () => {
    const star = { ...good(77.5), is_pr: true };
    const past = row("2026-12-02", bench(good(80)));
    const current = row("2026-12-08", bench(star, star, star, { ...good(100, 0), failed: true }));
    const report = weeklyReport([past, current], "2026-12-12");
    expect(report.current).toMatchObject({ volume: 930, records: 1, reps: 12 });
    expect(report.strength[0].delta).toBe(-2.5);
    expect(weeklyReport([past, { ...past, date: current.date }], "2026-12-12").strength[0].delta).toBe(0);
  });

  it("can show no data, a skipped week and earlier results", () => {
    expect(weeklyReport([], "2026-12-13")).toMatchObject({ canGoBack: false, strength: [], current: { sessions: 0 } });
    const report = weeklyReport(history, "2027-01-20");
    expect(report).toMatchObject({ canGoBack: true, current: { sessions: 0 }, previous: { sessions: 0 } });
  });
});
