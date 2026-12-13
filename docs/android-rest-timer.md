# Rest timer outside Just Pull

**Why** · You can check how long is left while the phone is locked or a different app is open. The public display contains only the countdown and a link back to Just Pull. Your exercise, weight and reps stay inside the app.

## Using it on Android

1. **Log Set** starts a rest as usual. On Android 13 and newer, allow notifications when prompted if you want the lock-screen clock. The rest begins when you log the set, even if you take a moment to answer.
2. Lock the phone and wake the display, or swipe down from the top in another app. Tap the timer notification to return to Just Pull. Unlock as usual if Android asks.
3. If you want larger numbers or see only a stopwatch at the top, tap **Float** next to the timer before leaving Just Pull. Drag the window to a corner. Closing the window leaves the rest running.
4. Add or subtract 30 seconds in Just Pull to change the finish time. **End** dismisses the rest. **Undo** also reverses the set you just logged.

**If you don’t see the timer** · Tap the countdown inside Just Pull to expand it and open **Notifications**. Check the app’s notification switch, the Rest timer category, Live Updates if available and your lock-screen settings. If you swipe a notification away, Just Pull waits until your next rest to show it again. The in-app timer and floating window can both work with notifications disabled.

## What the phone controls

- Just Pull uses a [system countdown](https://developer.android.com/reference/androidx/core/app/NotificationCompat.Builder#setChronometerCountDown(boolean)) in a silent notification on Android 8 and newer. The phone controls [permission to show notifications](https://developer.android.com/develop/ui/compose/notifications/notification-permission).
- On compatible Android 16 and newer devices the app requests a [Live Update](https://developer.android.com/develop/ui/views/notifications/live-update), which can show a small timer beside the phone clock. Android controls placement, timing and lock-screen visibility.
- [Picture-in-picture](https://developer.android.com/develop/ui/views/picture-in-picture) is optional. Just Pull opens a small, movable clock only when you choose **Float**. The timer uses no permission to draw over other apps.
- A powered-off display stays off. The timer does not wake the screen or schedule a loud alarm. The existing in-app vibration still depends on the app being awake.

## How it works

The workout sets one finish time. Android uses that time to keep the notification counting down while the app is in the background. If you change the duration, the app updates the same notification and any floating window.

Both displays clear when rest ends, you undo the set or you close the workout. The timer belongs to this workout screen. Force-stopping the app or restarting the phone can interrupt it. No workout details are sent to another service by this feature.

## What was tested

I logged made-up sets on two virtual phones. Both displayed a ticking countdown on the lock screen. The Android 17 phone also showed the time beside the system clock while Settings was open. The Android 16 phone showed a stopwatch icon there. Your phone may have different settings.

## Build notes

Expo includes the code in `modules/just-pull-rest` when creating an Android installer. The website, Expo Go and older installations retain their in-app timer. A wireless JavaScript update alone cannot add the Android module to an installed copy.

Android build 3 uses the existing app ID, signing key and production settings. Install it over the previous app and choose **Update**. If the phone asks you to uninstall Just Pull, stop and check which copy is installed. Uninstalling removes local data.

The [Android runtime version](https://docs.expo.dev/eas-update/runtime-versions/) `1.0.0-rest.2` keeps wireless updates for the timer and Expo maintenance fixes compatible with this installer. Android build 1 and the existing iOS app use `1.0.0`. The intermediate build 2 uses `1.0.0-rest.1` and can be skipped.

For future JavaScript-only changes, publish from a revision with the matching native code and runtime, using the production environment and channel. Target Android only for this release line. New native code needs another installer and a fresh runtime.

The production build uses Expo's existing sign-in and storage settings. The separate preview profile needs its own settings to support sign-in. When adding a new top-level build input, include it in `.easignore` and check the Android archive with `eas build:inspect`.
