import { correctSavedSet, type SetChange } from "../setCorrections";
import { recordCount } from "../records";
import { getProgramDay } from "../program";
import type { WorkoutLogRow } from "../types";

function saved(n: number, weight: number, star = false, uid = "a"): WorkoutLogRow {
  const date = `2026-12-0${n}`;
  const time = date + "T15:05:00Z";
  return {
    id: String(n), user_id: uid, day: 2, week: 1, cycle: 2, date,
    created_at: time, updated_at: time, completed_at: time,
    exercises: [{ ...getProgramDay(2).exercises[0], sets: [1, 2, 3].map(i =>
      ({ weight, reps: 4, failed: false, is_amrap: false, is_pr: i === 3 && star })) }],
  };
}
const edit = (row: WorkoutLogRow, weight: number): SetChange => ({
  key: "bench_4", index: 0, original: row.exercises[0].sets[0], weight, reps: 4, failed: false,
});
test("correcting an earlier high entry can reveal a later personal best without changing sets", () => {
  const a = saved(1, 180);
  a.exercises[0].sets[0].weight = 240;
  const b = saved(2, 185);
  const foreign = saved(3, 285, true, "b");
  const before = JSON.stringify([a, b, foreign]);
  const changes = correctSavedSet([b, foreign, a], "a", a.id, edit(a, 180))!;
  expect(changes.map(row => row.id)).toEqual(["1", "2"]);
  expect(changes.map(recordCount)).toEqual([0, 1]);
  expect(changes[0].exercises[0].sets.map(s => s.weight)).toEqual([180, 180, 180]);
  expect(changes[1].exercises[0].sets[2]).toEqual({ ...b.exercises[0].sets[2], is_pr: true });
  expect(JSON.stringify([a, b, foreign])).toBe(before);
});
test("a corrected heavier set can invalidate a later star without replaying old training cycles", () => {
  const a = saved(1, 175);
  const b = saved(2, 180, true);
  const c = saved(3, 210, true);
  const changes = correctSavedSet([a, b, c], "a", a.id, edit(a, 190))!;
  expect(changes.map(row => row.id)).toEqual(["1", "2"]);
  expect(changes.map(recordCount)).toEqual([0, 0]);
});
test("preserves the original goal and a first record can be corrected back", () => {
  const a = saved(1, 185, true);
  const changed = correctSavedSet([a], "a", a.id, { ...edit(a, 185), reps: 3 })![0];
  expect(recordCount(changed)).toBe(0);
  const back = correctSavedSet([changed], "a", a.id, edit(changed, 185))![0];
  expect(recordCount(back)).toBe(1);
  const incomplete = { ...back, exercises: [{ ...back.exercises[0], planned_sets: 4 }] };
  expect(recordCount(correctSavedSet([incomplete], "a", a.id, edit(incomplete, 285))![0])).toBe(0);
});
test("never changes a deleted, foreign, stale, invalid or missing workout", () => {
  const row = saved(1, 140);
  const correction = edit(row, 180);
  expect(correctSavedSet([row], "b", "1", correction)).toBeNull();
  expect(correctSavedSet([{ ...row, deleted: true }], "a", "1", correction)).toBeNull();
  expect(correctSavedSet([row], "a", "2", correction)).toBeNull();
  expect(correctSavedSet([row], "a", "1", { ...correction, key: "ohp_4" })).toBeNull();
  expect(correctSavedSet([row], "a", "1", { ...correction, reps: -1 })).toBeNull();
  expect(correctSavedSet([row], "a", "1", { ...correction, original: { ...correction.original, weight: 160 } })).toBeNull();
});
