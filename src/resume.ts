import { nextUnfinished } from "./workoutProgress";
import type { CurrentSessionData, RestDeadline, SetDraft, WorkoutPosition } from "./types";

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
  const result: WorkoutPosition = { index, skipped: review ? skipped : skipped.filter(i => i !== index), review };
  const { rest, draft, otherDrafts } = position ?? {};
  if (!review && rest && Number.isSafeInteger(rest.endAt) && rest.endAt > 0 &&
      Number.isFinite(rest.totalDuration) && rest.totalDuration > 0) {
    result.rest = { endAt: rest.endAt, totalDuration: rest.totalDuration };
  }
  function validDraft(value: SetDraft | undefined, slot: number): value is SetDraft {
    const lift = exercises[slot];
    return !!value && !!lift && value.key === lift.key && value.setIndex === lift.sets.length &&
      value.setIndex < targets[slot] && (value.load == null || (Number.isFinite(value.load) && value.load >= 0)) &&
      (value.reps == null || (Number.isSafeInteger(value.reps) && value.reps >= 0));
  }
  if (!review && validDraft(draft, index)) result.draft = { ...draft };
  if (otherDrafts) exercises.forEach((_, slot) => {
    const saved = otherDrafts[slot];
    if ((review || slot !== index) && validDraft(saved, slot)) {
      (result.otherDrafts ??= {})[slot] = { ...saved };
    }
  });
  return result;
}

// A lifter can check another exercise mid-warm-up or work through two
// movements in turn. Keep one unfinished entry per slot until it is logged.
function moveTo(current: WorkoutPosition, index: number, review: boolean): WorkoutPosition {
  const otherDrafts = { ...current.otherDrafts };
  if (current.draft) otherDrafts[current.index] = current.draft;
  const draft = review ? undefined : otherDrafts[index];
  if (draft) delete otherDrafts[index];
  return {
    index, review, skipped: review ? current.skipped : current.skipped.filter(i => i !== index),
    ...(!review && current.rest ? { rest: current.rest } : {}),
    ...(draft ? { draft } : {}),
    ...(Object.keys(otherDrafts).length ? { otherDrafts } : {}),
  };
}

export function openLift(current: WorkoutPosition, index: number): WorkoutPosition {
  return moveTo(current, index, false);
}

export function advancePosition(current: WorkoutPosition, nextIndex: number, skip = false) {
  const skipped = skip ? [...new Set([...current.skipped, current.index])] : current.skipped;
  return moveTo({ ...current, skipped }, nextIndex < 0 ? current.index : nextIndex, nextIndex < 0);
}

export function positionAfterSet(
  current: WorkoutPosition, lastSet: boolean, nextIndex: number, seconds: number, now = Date.now(),
): WorkoutPosition {
  const next: WorkoutPosition = advancePosition({ ...current, draft: undefined }, lastSet ? nextIndex : current.index);
  return { ...next, rest: next.review ? undefined : startRest(seconds, now) };
}
