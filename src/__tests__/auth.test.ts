// Regression test for the silent-sync-death bug: on React Native the JS timer
// that supabase-js uses to auto-refresh the access token is suspended while the
// app is backgrounded, so the token expires and every sync request 401s — reads
// fall back to stale local cache and writes queue forever.  initAuth() must wire
// AppState to startAutoRefresh/stopAutoRefresh (and reconnect realtime on
// foreground), per the Supabase React Native guidance.
//
// Variables referenced inside a jest.mock factory must be prefixed with `mock`
// (babel-plugin-jest-hoist rule) and must not be read at factory-eval time
// (temporal dead zone), hence the lazy access below.

let mockAppStateCallback: ((state: string) => void) | null = null;
const mockRemove = jest.fn(() => {
  mockAppStateCallback = null;
});

jest.mock("react-native", () => ({
  AppState: {
    currentState: "active",
    addEventListener: jest.fn((_event: string, cb: (state: string) => void) => {
      mockAppStateCallback = cb;
      return { remove: mockRemove };
    }),
  },
}));

let mockRealtimeConnected = false;

jest.mock("../lib/supabase", () => {
  const unsubscribe = jest.fn();
  return {
    supabase: {
      auth: {
        getSession: jest.fn(async () => ({
          data: { session: { user: { id: "u1" } } },
        })),
        onAuthStateChange: jest.fn(() => ({
          data: { subscription: { unsubscribe } },
        })),
        startAutoRefresh: jest.fn(),
        stopAutoRefresh: jest.fn(),
        _unsubscribe: unsubscribe, // exposed for assertions
      },
      realtime: {
        isConnected: jest.fn(() => mockRealtimeConnected),
        connect: jest.fn(),
      },
    },
  };
});

import { AppState } from "react-native";
import { supabase } from "../lib/supabase";
import { initAuth } from "../lib/auth";

const auth = supabase.auth as any;
const realtime = supabase.realtime as any;

describe("initAuth token auto-refresh wiring", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAppStateCallback = null;
    mockRealtimeConnected = false;
  });

  test("starts auto-refresh on mount and registers an AppState listener", async () => {
    await initAuth();
    expect(auth.startAutoRefresh).toHaveBeenCalled();
    expect(AppState.addEventListener).toHaveBeenCalledWith(
      "change",
      expect.any(Function)
    );
  });

  test("stops refresh when backgrounded; restarts + reconnects realtime on foreground", async () => {
    await initAuth();
    auth.startAutoRefresh.mockClear();

    mockAppStateCallback?.("background");
    expect(auth.stopAutoRefresh).toHaveBeenCalled();

    mockRealtimeConnected = false;
    mockAppStateCallback?.("active");
    expect(auth.startAutoRefresh).toHaveBeenCalled();
    expect(realtime.connect).toHaveBeenCalled();
  });

  test("does not reconnect realtime if already connected", async () => {
    await initAuth();
    mockRealtimeConnected = true;
    mockAppStateCallback?.("active");
    expect(realtime.connect).not.toHaveBeenCalled();
  });

  test("cleanup removes the AppState listener and unsubscribes auth", async () => {
    const cleanup = await initAuth();
    cleanup?.();
    expect(mockRemove).toHaveBeenCalled();
    expect(auth._unsubscribe).toHaveBeenCalled();
  });
});
