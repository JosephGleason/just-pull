import { useState, useRef, useCallback, useEffect } from "react";
import { AppState } from "react-native";
import * as Haptics from "expo-haptics";

interface TimerState {
  endAt: number;
  totalDuration: number;
  isRunning: boolean;
  // Keep Ready visible after natural completion until dismissed or restarted.
  isComplete: boolean;
}

function computeSecondsLeft(endAt: number): number {
  return Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
}

export function useTimer() {
  const [state, setState] = useState<TimerState>({
    endAt: 0,
    totalDuration: 0,
    isRunning: false,
    isComplete: false,
  });
  const [, setTick] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasFiredDoneRef = useRef(false);

  const secondsLeft = state.isRunning
    ? computeSecondsLeft(state.endAt)
    : 0;

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (state.isRunning && secondsLeft <= 0 && !hasFiredDoneRef.current) {
      hasFiredDoneRef.current = true;
      clearTimer();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setState((prev) => ({ ...prev, isRunning: false, isComplete: true }));
    }
  }, [state.isRunning, secondsLeft, clearTimer]);

  const start = useCallback(
    (seconds: number) => {
      clearTimer();
      hasFiredDoneRef.current = false;
      setState({
        endAt: Date.now() + seconds * 1000,
        totalDuration: seconds,
        isRunning: true,
        isComplete: false,
      });
      intervalRef.current = setInterval(() => {
        setTick((t) => t + 1);
      }, 1000);
    },
    [clearTimer]
  );

  const dismiss = useCallback(() => {
    clearTimer();
    hasFiredDoneRef.current = true;
    setState((prev) => ({ ...prev, isRunning: false, isComplete: false }));
  }, [clearTimer]);

  const adjust = useCallback((seconds: number) => {
    setState((prev) => {
      if (!prev.isRunning) return prev;
      const endAt = Math.max(Date.now(), prev.endAt + seconds * 1000);
      const totalDuration = Math.max(1, prev.totalDuration + (endAt - prev.endAt) / 1000);
      return { ...prev, endAt, totalDuration: Math.round(totalDuration) };
    });
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setTick((t) => t + 1);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    return clearTimer;
  }, [clearTimer]);

  return {
    endAt: state.isRunning ? state.endAt : 0,
    secondsLeft,
    isRunning: state.isRunning,
    isComplete: state.isComplete,
    totalDuration: state.totalDuration,
    progress:
      state.totalDuration > 0
        ? Math.max(0, Math.min(1, 1 - secondsLeft / state.totalDuration))
        : 0,
    start,
    dismiss,
    adjust,
  };
}
