import { auth$ } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { gymAccount } from "../lib/gymAccount";

// Use a fake session and HTTP transport. Never read a personal account.
jest.mock("../lib/auth", () => ({ auth$: { uid: { get: jest.fn() } } }));
jest.mock("../lib/supabase", () => ({ supabase: { auth: { getSession: jest.fn() } } }));

const oldFetch = global.fetch;
const session = supabase.auth.getSession as jest.Mock;
const uid = auth$.uid.get as jest.Mock;
const request = jest.fn();
const controller = new AbortController();
const account = "first";
const settings = { jp_g1_units: "kg", jp_g1_n_bench: "Hook 3" };

beforeEach(() => {
  jest.resetAllMocks();
  jest.replaceProperty(process, "env", {
    ...process.env,
    EXPO_PUBLIC_SUPABASE_URL: "https://account.example.invalid/",
    EXPO_PUBLIC_SUPABASE_ANON_KEY: "test-public-key",
  });
  global.fetch = request;
  uid.mockReturnValue(account);
  session.mockResolvedValue({ data: { session: { user: { id: account }, access_token: "sample" } } });
  request.mockResolvedValue({ ok: true, json: async () => ({ id: account, user_metadata: settings }) });
});

afterEach(() => {
  global.fetch = oldFetch;
  jest.restoreAllMocks();
});

test("reads the signed-in user's settings and sends only the edited fields", async () => {
  const signal = controller.signal;
  expect(await gymAccount.read(account, signal)).toEqual(settings);
  const change = { jp_g1_n_bench: null };
  await gymAccount.write(account, change, signal);
  const url = "https://account.example.invalid/auth/v1/user";
  const headers = expect.objectContaining({ Authorization: "Bearer sample", apikey: "test-public-key" });
  expect(request).toHaveBeenNthCalledWith(1, url, expect.objectContaining({ method: "GET", headers, signal }));
  expect(request).toHaveBeenNthCalledWith(2, url, expect.objectContaining({
    method: "PUT", headers, signal, body: JSON.stringify({ data: change }),
  }));
});

test("sign-out, a different session and cancellation all stop a waiting upload before it sends", async () => {
  const write = (signal = controller.signal) => gymAccount.write(account, settings, signal);
  uid.mockReturnValueOnce(null);
  await expect(write()).rejects.toThrow("Account changed");
  session.mockResolvedValueOnce({ data: { session: { user: { id: "second" } } } });
  await expect(write()).rejects.toThrow("Account changed");
  const cancelled = new AbortController();
  cancelled.abort();
  await expect(write(cancelled.signal)).rejects.toThrow("Account changed");
  expect(request).not.toHaveBeenCalled();
});

test("a switch during download or a different returned user cannot confirm a backup", async () => {
  const read = () => gymAccount.read(account, controller.signal);
  uid.mockReturnValueOnce(account).mockReturnValueOnce("second");
  await expect(read()).rejects.toThrow("Unverified account");
  request.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "second", user_metadata: settings }) });
  await expect(read()).rejects.toThrow("Unverified account");
});

test("missing preferences and service errors cannot count as empty accounts", async () => {
  request.mockResolvedValueOnce({ ok: true, json: async () => ({ id: account }) });
  await expect(gymAccount.read(account, controller.signal)).rejects.toThrow("Unverified account");
  request.mockResolvedValueOnce({ ok: false });
  await expect(gymAccount.write(account, settings, controller.signal)).rejects.toThrow("Account unavailable");
});
