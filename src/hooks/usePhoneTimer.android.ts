import { useEffect, useState } from "react";
import { Alert, AppState, Linking, PermissionsAndroid, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import type { PhoneTimer } from "./usePhoneTimer";

type DisplayStatus = "idle" | "visible" | "hidden" | "permission" | "blocked";
interface RestDisplay {
  sync(startedAt: number, endAt: number): Promise<DisplayStatus>;
  canFloat(): boolean;
  floatTimer(): Promise<boolean>;
  notificationSettings(): Promise<void>;
}

// Optional so Expo Go, an older installed build and Android 7 keep the in-app timer.
const display =
  Number(Platform.Version) >= 26 ? requireOptionalNativeModule<RestDisplay>("JustPullRest") : null;
const canFloat = display?.canFloat();
const askedKey = "just-pull:asked-rest-notifications";
let permissionRequest: Promise<boolean> | undefined;

async function askOnce(stillRunning: () => boolean) {
  if (await AsyncStorage.getItem(askedKey)) return false;
  if (!stillRunning() || AppState.currentState !== "active") return false;
  const choice = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
  );
  await AsyncStorage.setItem(askedKey, "1");
  return choice === PermissionsAndroid.RESULTS.GRANTED;
}

async function floatTimer() {
  try {
    if (await display?.floatTimer()) return;
  } catch {
    // Android may restrict picture-in-picture for this user or device.
  }
  Alert.alert("Floating timer unavailable", "Your rest clock is still in Just Pull.");
}

function openSettings() {
  void display?.notificationSettings().catch(() =>
    Linking.openSettings().catch(() => {
      Alert.alert("Open Android settings", "Choose Apps, then Just Pull and Notifications.");
    })
  );
}

/** Only send deadline changes. A backgrounded JS thread need not tick. */
export function usePhoneTimer(endAt: number, duration: number): PhoneTimer | undefined {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!display) return;
    const phone = display;
    if (!endAt) {
      void phone.sync(0, 0).catch(() => {});
      return;
    }

    let current = true;
    const running = () => current && Date.now() < endAt;
    const startedAt = endAt - duration * 1000;
    const update = async (ask: boolean) => {
      if (!running()) return;
      try {
        let status = await phone.sync(startedAt, endAt);
        if (status === "permission" && ask && running()) {
          // After a denial the user can opt in from the expanded timer.
          permissionRequest ??= askOnce(running).finally(() => {
            permissionRequest = undefined;
          });
          const granted = await permissionRequest;
          if (granted && running()) status = await phone.sync(startedAt, endAt);
        }
        if (current) setBlocked(status === "permission" || status === "blocked");
      } catch {
        // A failed permission request must never interrupt logging or undo.
        if (current) setBlocked(true);
      }
    };

    void update(true);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void update(false);
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, [endAt, duration]);

  useEffect(
    () => () => {
      void display?.sync(0, 0).catch(() => {});
    },
    []
  );

  if (!display || !endAt) return undefined;
  return {
    floatTimer: canFloat ? floatTimer : undefined,
    notificationsBlocked: blocked,
    openSettings,
  };
}
