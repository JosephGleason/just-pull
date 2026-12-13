import React from "react";
import { act, create } from "react-test-renderer";
import { useTimer } from "../hooks/useTimer";
import * as Haptics from "expo-haptics";

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

let mockAppStateCallback: ((state: string) => void) | null = null;

jest.mock("react-native", () => ({
  AppState: {
    addEventListener: jest.fn((_event: string, callback: (state: string) => void) => {
      mockAppStateCallback = callback;
      return { remove: jest.fn(() => { mockAppStateCallback = null; }) };
    }),
  },
}));

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
}));


type TimerResult = ReturnType<typeof useTimer>;

function renderTimerHook() {
  const result = { current: undefined as unknown as TimerResult };

  function HookContainer() {
    result.current = useTimer();
    return null;
  }

  act(() => {
    create(React.createElement(HookContainer));
  });

  return { result };
}

beforeEach(() => {
  jest.useFakeTimers();
  mockAppStateCallback = null;
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useTimer", () => {
  test("starts with 0 seconds and not running", () => {
    const { result } = renderTimerHook();
    expect(result.current.secondsLeft).toBe(0);
    expect(result.current.isRunning).toBe(false);
  });

  test("start begins countdown", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(60));
    expect(result.current.secondsLeft).toBe(60);
    expect(result.current.isRunning).toBe(true);
  });

  test("countdown decrements via wall clock", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(5));
    act(() => jest.advanceTimersByTime(2000));
    expect(result.current.secondsLeft).toBe(3);
  });

  test("dismiss stops timer immediately", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(60));
    act(() => result.current.dismiss());
    expect(result.current.isRunning).toBe(false);
    expect(result.current.secondsLeft).toBe(0);
  });

  test("adjust positive adds time", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(60));
    act(() => jest.advanceTimersByTime(10000));
    act(() => result.current.adjust(30));
    expect(result.current.secondsLeft).toBe(80);
  });

  test("adjust negative subtracts time", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(60));
    act(() => jest.advanceTimersByTime(10000));
    act(() => result.current.adjust(-20));
    expect(result.current.secondsLeft).toBe(30);
  });

  test("adjust negative clamps to 0", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(30));
    act(() => jest.advanceTimersByTime(20000));
    act(() => result.current.adjust(-60));
    // Trigger the completion effect
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.secondsLeft).toBe(0);
    expect(result.current.isRunning).toBe(false);
  });

  test("progress is 0 to 1", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(10));
    expect(result.current.progress).toBeCloseTo(0);
    act(() => jest.advanceTimersByTime(5000));
    expect(result.current.progress).toBeCloseTo(0.5);
  });

  test("timer completes and fires haptic", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(3));
    act(() => jest.advanceTimersByTime(4000));
    expect(result.current.isRunning).toBe(false);
    expect(result.current.secondsLeft).toBe(0);
    expect(Haptics.notificationAsync).toHaveBeenCalled();
  });

  test("natural completion sets isComplete so the overlay can stay mounted", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(3));
    act(() => jest.advanceTimersByTime(4000));
    expect(result.current.isComplete).toBe(true);
    expect(result.current.isRunning).toBe(false);
  });

  test("dismiss clears isComplete so the overlay unmounts", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(3));
    act(() => jest.advanceTimersByTime(4000));
    expect(result.current.isComplete).toBe(true);
    act(() => result.current.dismiss());
    expect(result.current.isComplete).toBe(false);
  });

  test("start resets isComplete from a prior completed timer", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(3));
    act(() => jest.advanceTimersByTime(4000));
    expect(result.current.isComplete).toBe(true);
    act(() => result.current.start(60));
    expect(result.current.isComplete).toBe(false);
    expect(result.current.isRunning).toBe(true);
  });

  test("foreground resume updates time correctly", () => {
    const { result } = renderTimerHook();
    act(() => result.current.start(60));
    act(() => jest.advanceTimersByTime(30000));
    act(() => { mockAppStateCallback?.("active"); });
    expect(result.current.secondsLeft).toBe(30);
  });
});

test("changing rest time updates the total and preserves time already spent", () => {
  const { result } = renderTimerHook();
  act(() => result.current.start(60));
  act(() => jest.advanceTimersByTime(20000));
  act(() => result.current.adjust(30));
  expect(result.current.totalDuration).toBe(90);
  expect(result.current.progress).toBeCloseTo(20 / 90);
  act(() => result.current.adjust(-60));
  expect(result.current.totalDuration).toBe(30);
  expect(result.current.secondsLeft).toBe(10);
  expect(result.current.progress).toBeCloseTo(20 / 30);
});

test("restores the absolute deadline, persists adjustments only, and never buzzes for an old rest", () => {
  const update = jest.fn();
  const buzz = jest.mocked(Haptics.notificationAsync);
  buzz.mockClear();
  let current!: TimerResult;
  function Timer({ endAt }: { endAt: number }) {
    current = useTimer({ rest: { endAt, totalDuration: 90 }, change: update });
    return null;
  }
  const start = Date.now();
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(React.createElement(Timer, { endAt: start + 46500 })); });
  expect(current.secondsLeft).toBe(47);
  act(() => jest.advanceTimersByTime(14_000));
  expect(current.secondsLeft).toBe(33);
  expect(update).not.toHaveBeenCalled();
  act(() => current.adjust(30));
  expect(update).toHaveBeenCalledWith({ endAt: start + 76500, totalDuration: 120 });
  act(() => tree.unmount());
  act(() => jest.advanceTimersByTime(60_000));
  act(() => { tree = create(React.createElement(Timer, { endAt: start + 46500 })); });
  expect(current.isComplete).toBe(true);
  expect(current.secondsLeft).toBe(0);
  expect(buzz).not.toHaveBeenCalled();
  act(() => current.dismiss());
  expect(update).toHaveBeenLastCalledWith(undefined);
  act(() => tree.unmount());
});
