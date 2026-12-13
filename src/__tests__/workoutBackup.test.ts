import { type BackupReader, type SavedWorkout, isVerified, verifyWorkoutBackup } from "../workoutBackup";

const uid = "jo";
const workout: SavedWorkout = {
  user_id: uid, id: "a", date: "2026-12-10", day: 2, week: 1, cycle: 1,
  completed_at: "2026-12-10T19:30:00.000Z",
  exercises: [{
    name: "Bench", key: "bench_4", type: "red", reps: 4,
    sets: [{ weight: 100, reps: 4, is_pr: false, is_amrap: false }],
  }],
};
const snapshot = { uid, history: [workout], active: null };
const session = { id: uid, data: {
  day: workout.day, week: workout.week, cycle: workout.cycle,
  started_at: workout.completed_at!, exercises: workout.exercises,
} };
function reader(rows: SavedWorkout[] = [workout]): BackupReader {
  return {
    history: jest.fn(async () => rows),
    active: jest.fn(async () => session),
  };
}
const signal = new AbortController().signal;

describe("cloud confirmation", () => {
  it("compares the substance of each row, allowing Postgres JSON ordering and time offsets", async () => {
    const copy = { ...workout, completed_at: "2026-12-10T15:30:00-04:00",
      exercises: [{ ...workout.exercises[0], sets: [{ is_amrap: false, is_pr: false, reps: 4, weight: 100 }] }],
    };
    const db = reader([copy]);
    expect(isVerified(await verifyWorkoutBackup({ ...snapshot, active: session }, db, signal))).toBe(true);
    expect(db.history).toHaveBeenCalledWith(uid, ["a"], signal);
    expect(db.active).toHaveBeenCalledWith(uid, signal);
  });

  it.each([
    [], [{ ...workout, id: "b" }], [{ ...workout, deleted: true }], [{ ...workout, user_id: "bob" }],
    [{ ...workout, exercises: [] }], [{ ...workout, completed_at: null }], [{ ...workout, cycle: 2 }],
    [{ ...workout, exercises: [{ ...workout.exercises[0], sets: [{
      ...workout.exercises[0].sets[0], reps: 3,
    }] }] }],
  ].map(rows => ({ rows })))("does not confirm a missing, stale, deleted or foreign copy %#", async ({ rows }) => {
    expect(isVerified(await verifyWorkoutBackup(snapshot, reader(rows), signal))).toBe(false);
  });

  it("does not lose a newer open session behind a green history indicator", async () => {
    const db = reader();
    db.active = async () => ({ id: uid, data: { ...session.data, exercises: [] } });
    expect(await verifyWorkoutBackup({ ...snapshot, active: session }, db, signal))
      .toEqual({ matched: 1, total: 1, active: "missing" });
    expect(isVerified({ total: 1, matched: 1, active: "missing" })).toBe(false);
  });

  it("doesn't send another user's keys to the reader", async () => {
    const db = reader();
    await expect(verifyWorkoutBackup({ ...snapshot, uid: "switched" }, db, signal)).rejects.toThrow();
    await expect(verifyWorkoutBackup({ ...snapshot, active: { ...session, id: "other" } }, db, signal)).rejects.toThrow();
    expect(db.history).not.toHaveBeenCalled();
    expect(db.active).not.toHaveBeenCalled();
  });

  it("doesn't show a success or contact the server for empty history", async () => {
    const db = reader();
    const empty = await verifyWorkoutBackup({ ...snapshot, history: [] }, db, signal);
    expect(isVerified(empty)).toBe(false);
    expect(db.history).not.toHaveBeenCalled();
    expect(db.active).not.toHaveBeenCalled();
  });

  it("pages long histories and accepts unordered rows", async () => {
    const history = Array.from({ length: 84 }, (_, i) => ({ ...workout, id: String(i) }));
    const db = reader();
    db.history = jest.fn(async (_, ids) => history.filter(w => ids.includes(w.id)).reverse());
    const result = await verifyWorkoutBackup({ ...snapshot, history }, db, signal);
    expect(db.history).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ total: 84, matched: 84, active: "none" });
  });

  it("treats a failed read and a cancelled check as unconfirmed", async () => {
    const db = reader();
    db.history = async () => { throw new Error("offline"); };
    await expect(verifyWorkoutBackup(snapshot, db, signal)).rejects.toThrow("offline");
    const abort = new AbortController();
    db.history = async () => { abort.abort(); return [workout]; };
    await expect(verifyWorkoutBackup(snapshot, db, abort.signal)).rejects.toThrow("cancelled");
  });
});
