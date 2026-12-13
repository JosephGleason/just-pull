# Workout reliability on Android

## Get the update

Open Just Pull with an internet connection. Give the app a few seconds, swipe it away from recent apps, then reopen it. On Android build 3, open **≡ → Program** and look for **Gym Backup** below **Gym Plates**. Keep the app installed and keep your phone data in place.

## Five things you can do

1. **Change units.** Tap **≡ → Units**. A 185 lb bench shows as 83.91 kg and returns to 185 lb. Targets, working weights, previous sets, body weight and height use the chosen display units. Each unit has its own physical bar and plate inventory. Changing the display leaves stored numbers alone. If an older app already mislabeled a lift, check it against your own log before correcting it.
2. **Fix a set.** During a workout or in the review, tap **Edit Sets**, select a set, fix the weight, reps or completion status, then tap **Save Changes**. Later sets and the rest timer stay in place. For a saved workout, tap **Hist → workout → set**. Corrections update totals and relevant record stars. They leave the current program and next training day intact.
3. **Resume.** From **Today**, tap **Resume**. The app remembers the selected lift, skipped lifts, the next set’s weight and reps, and whether you had reached review. Time away counts toward rest. If the countdown ended, the app shows **Ready**. A session saved by an older release can still open at the next unfinished lift.
4. **Read elapsed time.** Open **Hist** and tap a workout for its full duration. This is the time between starting and saving, including rests and time with the app closed. Older workouts without a recorded start show a dash. A delayed upload cannot lengthen a workout.
5. **Check the gym copy.** Open **≡ → Gym Backup** and tap **Check Gym Backup**. A signed-in phone checks the account copy of your setup notes, lift timers, units, bars and plates. After it says **Backed up**, signing into the same account on a new device restores them. **No changes** means you have no custom gym settings. The separate status on Today covers your workouts and active session.

## Before changing phones

**Waiting** or **Checking** can appear briefly after a change. If you see **Unconfirmed**, keep the app installed, reconnect and tap **Check Gym Backup**. New settings remain on the first phone until confirmed. **Storage full** means the next change exceeds the app’s account storage allowance. Use **Export Data** for a personal copy, then shorten setup notes and check again. Treat the export as private.

Keep notes to equipment cues such as “Seat 4”. They are stored in [Supabase account fields](https://supabase.com/docs/reference/javascript/auth-updateuser) that can appear in [sign-in tokens](https://supabase.com/docs/guides/auth/jwt-fields). Keep sensitive personal details out of notes.

## How it works

- The profile unit is the reference for existing numbers. The unit preference controls display and entry. Conversion uses 0.45359237 kg per pound. Reusing the displayed target preserves its original value, avoiding rounding drift.
- The session stores the current position and rest end time when a set changes. The running clock reads that end time. The saved workout keeps the start time on the first retained exercise. The server’s creation time may reflect when the phone got online.
- A correction checks the signed-in owner and the original set before saving. During a session the program can reconsider a record attempt. In History the app rechecks affected results without replaying training cycles.
- Gym changes and the list of fields awaiting backup are saved together on the phone. Each note, lift timer, display preference and rack has its own account field. A fresh install reads existing data before sending changes. The last successful edit to the same field wins. A separate read confirms the account copy after a write.
- Just Pull caps new account data at 2,800 bytes including existing account fields. If already above this limit it allows changes that shrink the data. This is an app precaution to keep sign-in data small. No text is silently shortened. Workout history uses separate storage.

## Checks for future releases

Run `npx tsc --noEmit` and `npm test -- --runInBand`. Use a sample account to try switching units twice, correcting the first of three sets, closing during a rest, reopening offline, and saving after reconnecting. Check both the elapsed time and the number of saved workouts. For gym settings, use a clean test installation with the same sample account, then a different account to check isolation.
