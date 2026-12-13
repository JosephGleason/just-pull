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
  expect(openLift(position, 0)).toEqual({ rest: current.rest, index: 0, skipped: [], review: false });
  expect(current.skipped).toEqual([0]);
});

test("skip and return, review and next set keep skips without renewing an old rest", () => {
  const after = advancePosition(current, 3, true);
  expect(read(after)).toEqual({ index: 3, skipped: [0, 2], review: false, rest: current.rest });
  const review = advancePosition(after, -1, true);
  expect(read(review)).toEqual({ index: 3, skipped: [0, 2, 3], review: true });
  expect(read(openLift(review, 2))).toEqual({ index: 2, skipped: [0, 3], review: false });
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
