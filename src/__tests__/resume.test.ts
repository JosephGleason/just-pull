import { advancePosition, openLift, positionAfterSet, resumePosition, startRest } from "../resume";
import { nextUnfinished } from "../workoutProgress";
import type { CurrentSessionData, WorkoutPosition } from "../types";
import { getProgramDay } from "../program";

const session: CurrentSessionData = {
  day: 2, week: 1, cycle: 3, started_at: "2026-12-13T08:00:00Z",
  exercises: getProgramDay(2).exercises.map(ex => ({ ...ex, sets: [] })),
};
const targets = [3, 3, 3, 3];
const current: WorkoutPosition = { index: 2, skipped: [0], review: false, rest: startRest(60, 10_000),
  draft: { key: "flies_12", setIndex: 0, load: 27.5, reps: 13 } };
const read = (position: WorkoutPosition) => resumePosition(JSON.parse(JSON.stringify({ ...session, position })), targets);

test("new, older and completely logged workouts have a sensible destination", () => {
  expect(resumePosition(null, [])).toEqual({ index: 0, skipped: [], review: false });
  expect(resumePosition(session, [0, 3, 3, 3]).index).toBe(1);
  expect(resumePosition(session, [0, 0, 0, 0]).review).toBe(true);
  expect(resumePosition({ ...session, position: current }, [0, 0, 0, 0]).review).toBe(false);
});

test("a manually selected lift, skipped tab and unfinished input survive a round trip", () => {
  const position = read(current);
  expect(position).toEqual(current);
  expect(nextUnfinished(session.exercises, targets, 3, new Set(position.skipped))).toBe(1);
  const switched = openLift(position, 0);
  expect(switched).toEqual({ rest: current.rest, index: 0, skipped: [], review: false, otherDrafts: { 2: current.draft } });
  expect(read(openLift(read(switched), 2)).draft).toEqual(position.draft);
  expect(current.skipped).toEqual([0]);
});

test("skip and return, review and next set keep skips without renewing an old rest", () => {
  const after = advancePosition(current, 3, true);
  expect(read(after)).toEqual({ index: 3, skipped: [0, 2], review: false, rest: current.rest, otherDrafts: { 2: current.draft } });
  const review = advancePosition(after, -1, true);
  expect(read(review)).toEqual({ index: 3, skipped: [0, 2, 3], review: true, otherDrafts: { 2: current.draft } });
  expect(read(openLift(review, 2))).toEqual({ index: 2, skipped: [0, 3], review: false, draft: current.draft });
  expect(read(positionAfterSet(current, false, 3, 90, 40_000))).toEqual({
    index: 2, skipped: [0], review: false, rest: { endAt: 130_000, totalDuration: 90 },
  });
  expect(read(positionAfterSet(current, true, 3, 0))).toEqual({ index: 3, skipped: [0], review: false });
  expect(read(positionAfterSet(current, true, -1, 90))).toEqual({ index: 2, skipped: [0], review: true });
});

test("ignore stale drafts, invalid navigation and broken deadlines", () => {
  expect(read({ ...current, index: 12, skipped: [-1, 0, 0, 11], rest: { endAt: 0, totalDuration: 0 } }))
    .toEqual({ index: 1, skipped: [0], review: false });
  expect(read({ ...current, draft: { ...current.draft!, setIndex: 1 } }).draft).toBeUndefined();
  expect(read({ ...current, draft: { ...current.draft!, load: -2 } }).draft).toBeUndefined();
  expect(read({ ...current, draft: { ...current.draft!, key: "swap_machine_press_4" } }).draft).toBeUndefined();
  expect(read({ ...current, skipped: [0, 2] }).skipped).toEqual([0]);
});

test("switching and reopening preserve each entry, logging consumes only that lift's draft", () => {
  const bench = { key: "bench_4", setIndex: 0, load: 165, reps: 6 };
  const two = read({ ...openLift(current, 0), draft: bench });
  expect(read(openLift(two, 0))).toEqual(two);
  const flies = read(openLift(two, 2));
  expect(flies.draft).toEqual(current.draft);
  expect(flies.otherDrafts).toEqual({ 0: bench });
  expect(read(openLift(flies, 0)).draft).toEqual(bench);
  const next = read(positionAfterSet(flies, true, 0, 60, 1000));
  expect(next.draft).toEqual(bench);
  expect(next.otherDrafts).toBeUndefined();
  expect(read(openLift(next, 2)).draft).toBeUndefined();
});

test("an inactive draft from another movement, a logged set or a bad value cannot reappear", () => {
  const bench = { key: "bench_4", setIndex: 0, load: 165, reps: 6 };
  for (const changed of [{ key: "swap_db_bench_4" }, { setIndex: 1 }, { reps: -1 }, { load: -5 }]) {
    const pos = read({ ...current, otherDrafts: { 0: { ...bench, ...changed }, 2: bench, 9: bench } });
    expect(pos.otherDrafts).toBeUndefined();
    expect(openLift(pos, 0).draft).toBeUndefined();
  }
});
