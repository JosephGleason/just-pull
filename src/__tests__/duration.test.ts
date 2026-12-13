import { durationLabel, elapsedClock, elapsedSeconds, workoutSeconds } from "../utils/date";

test("measures real elapsed time across midnight, offsets and a delayed upload", () => {
  const row = {
    created_at: "2026-12-16T13:40:10Z", completed_at: "2026-12-14T05:01:04Z",
    exercises: [{ session_started_at: "2026-12-13T23:58:00-04:00" }],
  };
  const seconds = workoutSeconds(row);
  expect(seconds).toBe(3784);
  expect(elapsedClock(seconds)).toBe("1:03:04");
  expect(durationLabel(seconds)).toBe("1h 03m");
  expect(elapsedClock(36000)).toBe("10:00:00");
  expect(elapsedClock(75)).toBe("1:15");
  expect(durationLabel(75)).toBe("1m 15s");
  expect(durationLabel(30)).toBe("30s");
  expect(durationLabel(0)).toBe("<1s");
});

test("never substitutes upload time for a missing, backwards or invalid start", () => {
  const now = new Date("2026-12-13T18:45:00Z");
  const legacy = {
    created_at: "2026-12-13T18:00:00Z", completed_at: now.toISOString(), exercises: [{}],
  };
  expect(workoutSeconds(legacy)).toBeNull();
  expect(durationLabel(workoutSeconds(legacy))).toBe("—");
  expect(elapsedSeconds("2026-12-13T18:45:20Z", now.getTime())).toBeNull();
  expect(workoutSeconds({ completed_at: null, exercises: [{ session_started_at: now.toISOString() }] })).toBeNull();
  expect(elapsedClock(elapsedSeconds("bad time"))).toBe("—");
});

test("reopening the phone cache with millisecond-precise Date values gives the identical duration", () => {
  const row = {
    completed_at: "2026-12-13T21:42:46.097Z",
    exercises: [{ session_started_at: "2026-12-13T21:36:41.941Z" }],
  };
  const restored = JSON.parse(JSON.stringify(row), (_, v) =>
    typeof v === "string" && v.endsWith("Z") ? new Date(v) : v);
  expect(workoutSeconds(restored)).toBe(workoutSeconds(row));
  expect(elapsedClock(workoutSeconds(restored))).toBe("6:04");
});
