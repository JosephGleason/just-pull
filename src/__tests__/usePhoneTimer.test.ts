import React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, PermissionsAndroid } from "react-native";
import { usePhoneTimer } from "../hooks/usePhoneTimer.android";

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("expo", () => {
  const bridge = {
    canFloat: jest.fn(() => true),
    floatTimer: jest.fn().mockResolvedValue(true),
    notificationSettings: jest.fn().mockResolvedValue(undefined),
    sync: jest.fn(),
  };
  return { bridge, requireOptionalNativeModule: () => bridge };
});
jest.mock("react-native", () => ({
  Platform: { Version: 36 },
  AppState: { currentState: "active", addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  PermissionsAndroid: {
    PERMISSIONS: { POST_NOTIFICATIONS: "android.permission.POST_NOTIFICATIONS" },
    RESULTS: { GRANTED: "granted" },
    request: jest.fn(),
  },
  Alert: { alert: jest.fn() },
  Linking: { openSettings: jest.fn() },
}));

const bridge = jest.requireMock("expo").bridge;
const request = PermissionsAndroid.request as jest.Mock;
let tree: ReactTestRenderer | undefined;
let current: ReturnType<typeof usePhoneTimer>;
const start = Date.UTC(2026, 11, 13, 12);
function Timer({ end, duration }: { end: number; duration: number }) {
  current = usePhoneTimer(end, duration);
  return null;
}

async function render(end: number, duration = 90) {
  await act(async () => {
    const child = React.createElement(Timer, { end, duration });
    if (tree) tree.update(child);
    else tree = create(child);
  });
}

beforeEach(async () => {
  jest.spyOn(Date, "now").mockReturnValue(start);
  await AsyncStorage.clear();
  jest.clearAllMocks();
  bridge.sync.mockReset().mockResolvedValue("visible");
  request.mockReset().mockResolvedValue("granted");
});
afterEach(async () => {
  await act(async () => {
    tree?.unmount();
  });
  tree = undefined;
  jest.restoreAllMocks();
});

test("one OS deadline per change, independent of the app's one-second ticks", async () => {
  await render(start + 90000);
  await render(start + 90000);
  expect(bridge.sync).toHaveBeenCalledTimes(1);
  expect(bridge.sync).toHaveBeenCalledWith(start, start + 90000);
  await render(start + 120000, 120);
  expect(bridge.sync).toHaveBeenLastCalledWith(start, start + 120000);
  await render(0);
  expect(bridge.sync).toHaveBeenLastCalledWith(0, 0);
  expect(current).toBeUndefined();
  expect(request).not.toHaveBeenCalled();
});

test("permission grant publishes the original deadline without restarting rest", async () => {
  bridge.sync.mockResolvedValueOnce("permission");
  await render(start + 90000);
  expect(request).toHaveBeenCalledTimes(1);
  expect(bridge.sync.mock.calls).toEqual([
    [start, start + 90000],
    [start, start + 90000],
  ]);
  expect(current?.notificationsBlocked).toBe(false);
});

test("a denial is remembered and floating is still available", async () => {
  bridge.sync.mockResolvedValue("permission");
  request.mockResolvedValue("denied");
  await render(start + 90000);
  expect(current?.notificationsBlocked).toBe(true);
  await render(start + 105000);
  expect(request).toHaveBeenCalledTimes(1);
  current?.floatTimer?.();
  current?.openSettings();
  expect(bridge.floatTimer).toHaveBeenCalledTimes(1);
  expect(bridge.notificationSettings).toHaveBeenCalledTimes(1);
  bridge.sync.mockResolvedValue("visible");
  const listener = (AppState.addEventListener as jest.Mock).mock.calls.at(-1)[1];
  await act(async () => {
    listener("active");
  });
  expect(current?.notificationsBlocked).toBe(false);
});

test("closing the timer during Android's prompt cannot resurrect it", async () => {
  let grant!: (result: string) => void;
  request.mockReturnValue(
    new Promise<string>((resolve) => {
      grant = resolve;
    })
  );
  bridge.sync.mockResolvedValueOnce("permission");
  await render(start + 90000);
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => {
    tree?.unmount();
  });
  tree = undefined;
  await act(async () => {
    grant("granted");
  });
  expect(bridge.sync.mock.calls).toEqual([
    [start, start + 90000],
    [0, 0],
  ]);
});

test("notifications already blocked in settings do not trigger another prompt", async () => {
  bridge.sync.mockResolvedValue("blocked");
  await render(start + 90000);
  expect(current?.notificationsBlocked).toBe(true);
  expect(request).not.toHaveBeenCalled();
});

test("an expired interval never posts after resuming", async () => {
  await render(start + 90000);
  jest.mocked(Date.now).mockReturnValue(start + 91000);
  const listener = (AppState.addEventListener as jest.Mock).mock.calls[0][1];
  await act(async () => {
    listener("active");
  });
  expect(bridge.sync).toHaveBeenCalledTimes(1);
});

test("the non-Android fallback keeps all system controls out of the app", () => {
  const { usePhoneTimer: unsupported } = jest.requireActual("../hooks/usePhoneTimer.ts");
  expect(unsupported(start + 90000, 90)).toBeUndefined();
  expect(bridge.sync).not.toHaveBeenCalled();
});

test("a permission error leaves the workout's own countdown usable", async () => {
  bridge.sync.mockRejectedValueOnce(new Error("Notifications unavailable"));
  await render(start + 90000);
  expect(current?.notificationsBlocked).toBe(true);
  expect(request).not.toHaveBeenCalled();
  await render(start + 120000, 120);
  expect(current?.notificationsBlocked).toBe(false);
});

test("adjusting while the permission dialog is visible uses the latest finish time", async () => {
  let grant!: (result: string) => void;
  request.mockReturnValue(
    new Promise<string>((resolve) => {
      grant = resolve;
    })
  );
  bridge.sync.mockResolvedValueOnce("permission").mockResolvedValueOnce("permission");
  await render(start + 90000);
  await render(start + 120000, 120);
  await act(async () => {
    grant("granted");
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(bridge.sync.mock.calls).toEqual([
    [start, start + 90000],
    [start, start + 120000],
    [start, start + 120000],
  ]);
});
