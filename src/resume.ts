import { nextUnfinished } from "./workoutProgress";
import type { CurrentSessionData, RestDeadline, WorkoutPosition } from "./types";

export function startRest(seconds: number, now = Date.now()): RestDeadline | undefined {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  return { endAt: now + seconds * 1000, totalDuration: seconds };
}

// Older sessions have no position. Find the next open lift only in that
// case. A completed tab that the user is reviewing is also a valid position.
export function resumePosition(session: CurrentSessionData | null, targets: number[]): WorkoutPosition {
  if (!session) return { index: 0, skipped: [], review: false };
  const { exercises, position } = session;
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < exercises.length;
  const skipped = Array.isArray(position?.skipped) ? [...new Set(position.skipped.filter(valid))] : [];
  const first = nextUnfinished(exercises, targets, -1, new Set(skipped));
  const explicit = !!position && valid(position.index);
  const index = explicit ? position.index : Math.max(0, first);
  // Keep review even if sets remain. "Return" reopens any skipped lift.
  const review = explicit ? position.review === true : first === -1;
  if (review) return { index, skipped, review: true };
  const result: WorkoutPosition = { index, skipped: skipped.filter(i => i !== index), review: false };
  const { rest, draft } = position ?? {};
  if (rest && Number.isSafeInteger(rest.endAt) && rest.endAt > 0 &&
      Number.isFinite(rest.totalDuration) && rest.totalDuration > 0) {
    result.rest = { endAt: rest.endAt, totalDuration: rest.totalDuration };
  }
  const active = exercises[index];
  if (draft && active && draft.key === active.key && draft.setIndex === active.sets.length &&
      draft.setIndex < targets[index] && (draft.load == null || (Number.isFinite(draft.load) && draft.load >= 0)) &&
      (draft.reps == null || (Number.isSafeInteger(draft.reps) && draft.reps >= 0))) {
    result.draft = { ...draft };
  }
  return result;
}

export function openLift(current: WorkoutPosition, index: number): WorkoutPosition {
  return {
    index, review: false, skipped: current.skipped.filter(i => i !== index),
    ...(current.rest ? { rest: current.rest } : {}),
  };
}

export function advancePosition(current: WorkoutPosition, nextIndex: number, skip = false) {
  const skipped = skip ? [...new Set([...current.skipped, current.index])] : current.skipped;
  if (nextIndex < 0) return { index: current.index, skipped, review: true };
  return openLift({ ...current, skipped }, nextIndex);
}

export function positionAfterSet(
  current: WorkoutPosition, lastSet: boolean, nextIndex: number, seconds: number, now = Date.now(),
): WorkoutPosition {
  const next: WorkoutPosition = advancePosition(current, lastSet ? nextIndex : current.index);
  return { ...next, rest: next.review ? undefined : startRest(seconds, now) };
}
