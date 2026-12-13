import { useState, useRef, useEffect } from "react";
import { AppState } from "react-native";
import * as Haptics from "expo-haptics";
import type { RestDeadline } from "../types";
import { startRest } from "../resume";

// Save a single deadline with the session. Rendering a tick never touches
// storage, so the clock also works while Android suspends the app.
export function useTimer(session?: {
  rest?: RestDeadline;
  change: (rest?: RestDeadline) => void;
}) {
  const [local, setLocal] = useState<RestDeadline>();
  const rest = session ? session.rest : local;
  const change = session ? session.change : setLocal;
  const [, tick] = useState(0);
  const endAt = rest?.endAt ?? 0;
  const totalDuration = rest?.totalDuration ?? 0;
  const secondsLeft = endAt ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : 0;
  const isRunning = secondsLeft > 0;
  const isComplete = !!endAt && !isRunning;
  const previousDeadline = useRef(0);

  useEffect(() => {
    // Only vibrate after observing a running timer. Reopening an already
    // expired rest shows Ready without replaying the alert.
    const canVibrate = typeof navigator === "undefined" || navigator.userActivation?.hasBeenActive !== false;
    if (isComplete && previousDeadline.current === endAt && canVibrate) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    previousDeadline.current = isRunning ? endAt : 0;
    if (!isRunning) return;
    const update = () => tick(t => t + 1);
    const interval = setInterval(update, 1000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") update();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [endAt, isComplete, isRunning]);

  function adjust(seconds: number) {
    const now = Date.now();
    if (!rest || endAt <= now || !Number.isFinite(seconds)) return;
    const end = Math.max(now, endAt + seconds * 1000);
    change({ endAt: end, totalDuration: Math.max(1, Math.round(totalDuration + (end - endAt) / 1000)) });
  }

  return {
    endAt: isRunning ? endAt : 0,
    secondsLeft, isRunning, isComplete, totalDuration,
    progress: totalDuration > 0 ? Math.max(0, Math.min(1, 1 - secondsLeft / totalDuration)) : 0,
    start: (seconds: number) => change(startRest(seconds)),
    dismiss: () => change(undefined),
    adjust,
  };
}
