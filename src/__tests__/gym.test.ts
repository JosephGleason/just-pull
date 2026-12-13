import { movementKey } from "../program";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createGymStore, defaultGym, NOTE_LENGTH } from "../gym";
import { defaultRack } from "../utils/plates";

async function loaded(user = "lifter-a") {
  const store = createGymStore(user);
  await store.load();
  return store;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test("personal setup belongs to a movement, independent of rep range and different from a swap", async () => {
  expect(movementKey("incline_press_8")).toBe("incline_press");
  const a = await loaded();
  await a.saveNote("bench_4", "  Seat 4\npad 2   ");
  await a.saveNote("incline_press_8", "Pin 3");
  await a.saveNote("swap_machine_press_4", "Seat 6");
  const reopened = await loaded();
  expect(reopened.getSnapshot().gym.notes).toEqual({
    bench: "Seat 4\npad 2", incline_press: "Pin 3", swap_machine_press: "Seat 6",
  });
  await reopened.saveNote("bench_8", "Edited");
  expect(reopened.getSnapshot().gym.notes.bench).toBe("Edited");
  await reopened.saveNote("bench_4", "  ");
  expect((await loaded()).getSnapshot().gym.notes).toEqual({
    incline_press: "Pin 3", swap_machine_press: "Seat 6",
  });
});

test("another account on this phone has its own reminders and equipment", async () => {
  const first = await loaded();
  await first.saveNote("ohp_4", "My note");
  await first.saveRack("kg", { ...defaultRack("kg"), bar: 15 });
  const second = await loaded("lifter-b");
  expect(second.getSnapshot().gym).toEqual(defaultGym());
  await second.saveNote("ohp_8", "Other note");
  expect((await loaded()).getSnapshot().gym.notes.ohp).toBe("My note");
  await first.clear();
  expect((await loaded()).getSnapshot().gym).toEqual(defaultGym());
  expect((await loaded("lifter-b")).getSnapshot().gym.notes.ohp).toBe("Other note");
});

test("a queue preserves rapid note and plate edits, with independent lb and kg racks", async () => {
  const store = createGymStore("lifter-a");
  const notify = jest.fn();
  const stop = store.subscribe(notify);
  await Promise.all([
    store.load(),
    store.saveNote("bench_4", "First"),
    store.saveRack("lb", { bar: 35, plates: [] }),
    store.saveNote("bench_8", "Second"),
    store.saveNote("flies_12", "Seat"),
  ]);
  stop();
  expect(notify).toHaveBeenCalled();
  expect((await loaded()).getSnapshot().gym).toEqual({
    notes: { bench: "Second", flies: "Seat" },
    racks: { kg: defaultRack("kg"), lb: { bar: 35, plates: [] } },
  });
});

test("failed loads block writes until retry, failed writes preserve the last good value", async () => {
  const original = await loaded();
  await original.saveNote("ohp_4", "Original");
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(Error("read"));
  const reopened = await loaded();
  expect(reopened.getSnapshot().status).toBe("error");
  await expect(reopened.saveNote("ohp_4", "Wrong")).rejects.toThrow();
  await reopened.load();
  expect(reopened.getSnapshot().gym.notes.ohp).toBe("Original");
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(Error("write"));
  await expect(reopened.saveNote("ohp_8", "Should fail")).rejects.toThrow();
  expect(reopened.getSnapshot().gym.notes.ohp).toBe("Original");
  await reopened.saveNote("ohp_8", "Saved");
  expect((await loaded()).getSnapshot().gym.notes.ohp).toBe("Saved");
});

test("signed out, corrupted and unvalidated inputs cannot overwrite a saved profile", async () => {
  await expect(createGymStore(null).saveNote("curls_12", "No")).rejects.toThrow();
  jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce("{broken");
  const a = await loaded();
  expect(a.getSnapshot().status).toBe("error");
  await a.load();
  await expect(a.saveNote("curls_12", "a".repeat(NOTE_LENGTH + 1))).rejects.toThrow();
  await expect(a.saveRack("kg", { bar: 0, plates: [] })).rejects.toThrow();
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});
