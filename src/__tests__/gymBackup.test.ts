import AsyncStorage from "@react-native-async-storage/async-storage";
import { createGymStore, defaultGym } from "../gym";
import { type GymAccount, gymFields, syncGym } from "../gymBackup";
import { defaultRack } from "../utils/plates";

type Data = Record<string, unknown>;

function cloud() {
  const records = new Map<string, Data>();
  const account = {
    read: jest.fn(async (uid: string, _signal: AbortSignal): Promise<Data> => ({ ...records.get(uid) })),
    write: jest.fn(async (uid: string, patch: Data, _signal: AbortSignal) => {
      const props: Data = { ...records.get(uid) };
      for (const [key, value] of Object.entries(patch)) {
        if (value == null) delete props[key];
        else props[key] = value;
      }
      records.set(uid, props);
    }),
  } satisfies GymAccount;
  return { records, account };
}

async function phone(account: GymAccount, uid = "lifter") {
  const store = createGymStore(uid, account);
  await store.load();
  return store;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test("a previous release's notes and both custom racks migrate and restore to a clean phone", async () => {
  const { records, account } = cloud();
  const data = { notes: { bench: "Seat 6 · low", swap_machine_press: "Pin 3" },
    racks: { lb: { bar: 35, plates: [{ weight: 20, pairs: 3 }] }, kg: { ...defaultRack("kg"), bar: 15 } } };
  await AsyncStorage.setItem("just-pull:gym:v1:lifter", JSON.stringify(data));
  records.set("lifter", { other_app: true, jp_g1_n_ohp: "Hook 2" });
  const a = await phone(account);
  await a.sync();
  expect(a.getSnapshot()).toMatchObject({ backup: "verified", gym: { ...data, notes: { ...data.notes, ohp: "Hook 2" } } });
  expect(account.read).toHaveBeenCalledTimes(2);
  expect(account.write).toHaveBeenCalledTimes(1);
  await a.saveUnits("kg");
  await a.sync();
  await AsyncStorage.clear();
  const b = await phone(account);
  expect(b.getSnapshot().gym).toEqual(defaultGym());
  await b.sync();
  expect(b.getSnapshot().gym).toEqual(a.getSnapshot().gym);
  expect(b.getSnapshot().gym.units).toBe("kg");
  expect((await phone(account)).getSnapshot().gym).toEqual(a.getSnapshot().gym);
  expect(records.get("lifter")?.other_app).toBe(true);
  expect(account.write).toHaveBeenCalledTimes(2);
});

test("new phone never uploads its defaults, and other accounts cannot inherit them", async () => {
  const { records, account } = cloud();
  records.set("lifter", { jp_g1_n_bench: "Pad 2", jp_g1_lb: [40, 45, 6] });
  const a = await phone(account);
  await a.sync();
  expect(a.getSnapshot().gym.racks.lb).toEqual({ bar: 40, plates: [{ weight: 45, pairs: 6 }] });
  expect(account.write).not.toHaveBeenCalled();
  const b = await phone(account, "other");
  await b.sync();
  expect(b.getSnapshot()).toMatchObject({ gym: defaultGym(), backup: "empty" });
  await b.saveNote("bench_8", "Seat 8");
  await b.sync();
  expect(records.get("lifter")?.jp_g1_n_bench).toBe("Pad 2");
  expect(records.get("other")?.jp_g1_n_bench).toBe("Seat 8");
});

test("offline deletions and a rack reset survive restarts and preserve independent cloud edits", async () => {
  const { records, account } = cloud();
  const a = await phone(account);
  await a.saveNote("bench_4", "My bench");
  await a.saveRack("kg", { bar: 10, plates: [] });
  await a.sync();
  await a.saveNote("bench_8", "");
  await a.saveRack("kg", defaultRack("kg"));
  account.read.mockRejectedValueOnce(Error("offline"));
  await a.sync();
  expect(a.getSnapshot().backup).toBe("unconfirmed");
  records.set("lifter", { ...records.get("lifter"), jp_g1_n_curls: "Hook" });
  const b = await phone(account);
  await b.sync();
  expect(b.getSnapshot().gym).toEqual({ ...defaultGym(), notes: { curls: "Hook" } });
  expect(records.get("lifter")).toEqual({ jp_g1_n_curls: "Hook" });
  expect(b.getSnapshot().backup).toBe("verified");
});

test("a successful request without a matching server copy never reports success", async () => {
  const { account } = cloud();
  const store = await phone(account);
  await store.saveNote("bench_4", "Original");
  account.write.mockResolvedValueOnce(undefined);
  await store.sync();
  expect(store.getSnapshot().backup).toBe("unconfirmed");
  const fresh = await phone(account);
  expect(fresh.getSnapshot().gym.notes.bench).toBe("Original");
  await fresh.sync();
  expect(fresh.getSnapshot().backup).toBe("verified");
});

test("slow network work cannot delay or replace a newer local save", async () => {
  const { records, account } = cloud();
  const store = await phone(account);
  await store.saveNote("bench_4", "Old");
  let resume!: (value: Data) => void;
  account.read.mockImplementationOnce(() => new Promise(resolve => { resume = resolve; }));
  const first = store.sync();
  await Promise.resolve();
  await store.saveNote("bench_8", "New");
  resume({});
  await first;
  expect(store.getSnapshot()).toMatchObject({ gym: { notes: { bench: "New" } }, backup: "waiting" });
  await store.sync();
  expect(records.get("lifter")?.jp_g1_n_bench).toBe("New");
  expect(store.getSnapshot().backup).toBe("verified");
});

test("invalid cloud data and local save failures leave previous values alone", async () => {
  const { records, account } = cloud();
  const store = await phone(account);
  await store.saveNote("bench_4", "Keep");
  records.set("lifter", { jp_g1_lb: [0], jp_g1_n_bench: "Old" });
  await store.sync();
  expect(store.getSnapshot().backup).toBe("unconfirmed");
  expect(store.getSnapshot().gym.notes.bench).toBe("Keep");
  expect(account.write).not.toHaveBeenCalled();
  records.set("lifter", { jp_g1_kg: [15, 20, 3] });
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(Error("storage"));
  await store.sync();
  expect(store.getSnapshot().backup).toBe("unconfirmed");
  expect(store.getSnapshot().gym.racks.kg.bar).toBe(20);
  await store.sync();
  expect(store.getSnapshot().gym.racks.kg.bar).toBe(15);
});

test("clear removes only Just Pull settings, keeping unrelated fields and other accounts intact", async () => {
  const { records, account } = cloud();
  records.set("lifter", { unrelated: 12, jp_g1_kg: [15], jp_g1_n_bench: "Pin" });
  records.set("other", { jp_g1_n_curls: "Other" });
  const store = await phone(account);
  await store.sync();
  account.read.mockRejectedValueOnce(Error("network"));
  await expect(store.clear()).rejects.toThrow();
  expect(store.getSnapshot().gym.notes.bench).toBe("Pin");
  await store.clear();
  expect(records.get("lifter")).toEqual({ unrelated: 12 });
  expect(records.get("other")).toEqual({ jp_g1_n_curls: "Other" });
  expect((await phone(account)).getSnapshot().gym).toEqual(defaultGym());
});

test("a long collection never risks oversized sign-in data or silently truncates notes", async () => {
  const { account } = cloud();
  const store = await phone(account);
  for (let i = 0; i < 12; i++) await store.saveNote("lift" + i + "_4", "界".repeat(180));
  await store.sync();
  expect(store.getSnapshot().backup).toBe("capacity");
  expect(account.write).not.toHaveBeenCalled();
  expect((await phone(account)).getSnapshot().gym.notes.lift8).toBe("界".repeat(180));
  for (let i = 0; i < 12; i++) await store.saveNote("lift" + i + "_4", "Seat " + i);
  await store.sync();
  expect(store.getSnapshot().backup).toBe("verified");
});

test("cancelled work, unrelated keys and invalid pending keys cannot cause a write", async () => {
  const { account } = cloud();
  const ctrl = new AbortController();
  const local = { ...defaultGym(), notes: { bench: "Pad" } };
  ctrl.abort();
  await expect(syncGym(account, "uid", local, Object.keys(gymFields(local)), ctrl.signal)).rejects.toThrow();
  await expect(syncGym(account, "uid", local, ["role"], new AbortController().signal)).rejects.toThrow();
  expect(account.write).not.toHaveBeenCalled();
});

test("rest changes merge per movement, including zero, reset, fresh phone and older account data", async () => {
  const { records, account } = cloud();
  records.set("lifter", { jp_g1_n_bench: "Hook 4", jp_g1_r_curls: 45, unrelated: "safe" });
  const app = await phone(account);
  await app.saveRest("bench_4", 125);
  await app.saveRest("swap_db_bench_4", 0);
  await app.sync();
  expect(records.get("lifter")).toMatchObject({ jp_g1_r_bench: 125, jp_g1_r_swap_db_bench: 0,
    jp_g1_r_curls: 45, jp_g1_n_bench: "Hook 4", unrelated: "safe" });
  await AsyncStorage.clear();
  const fresh = await phone(account);
  await fresh.sync();
  expect(fresh.getSnapshot().gym.rests).toEqual({ bench: 125, swap_db_bench: 0, curls: 45 });
  await fresh.saveRest("bench_8");
  account.read.mockRejectedValueOnce(new Error("offline"));
  await fresh.sync();
  const reopened = await phone(account);
  expect(reopened.getSnapshot().gym.rests).toEqual({ swap_db_bench: 0, curls: 45 });
  await reopened.sync();
  expect(records.get("lifter")).not.toHaveProperty("jp_g1_r_bench");
  records.get("lifter")!.jp_g1_r_curls = -5;
  await reopened.sync();
  expect(reopened.getSnapshot().backup).toBe("unconfirmed");
  expect(reopened.getSnapshot().gym.rests?.curls).toBe(45);
  await reopened.clear();
  expect(records.get("lifter")).toEqual({ unrelated: "safe" });
});
