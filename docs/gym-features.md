# Just Pull gym features

See [Workout tools](workout-tools.md) for typed entries, the warm-up checklist, dumbbells, rest times and illustrated guides.

## On the phone

- Tap a lift on **Today** and choose **Add setup note**, or tap **Note** during a workout. Pin a reminder such as “Seat 4, back pad 2”. Tap the reminder to edit or remove it. Four- and eight-rep days share the same setup for that lift.
- Open **≡ → Gym Plates** or **Plates → Gym Plates**. Enter the empty bar weight. Count matched pairs of each plate size. Zero means that size is unavailable. Save to update the plate diagram, warm-ups and next-set hints. Pounds and kilograms have separate racks.
- When the chosen load is unavailable, tap a nearby total to change the weight before logging. Use the diagram to preview adjacent loads. If you used different equipment, the confirmation lets you record what you actually lifted. Your programmed target is still the reference for a record attempt.
- Tap **Swap** beside a lift for another exercise today. Choose a starting weight for the substitute. For a two-dumbbell replacement enter one under **Per Hand** or switch to **Total** to enter the pair. Confirm the displayed combined weight. **Swap → Return to** switches back. Already logged sets stay with the exercise performed. A full visit to the gym can include several movements in the same scheduled slot.
- Review saved exercises in **Hist**. Tap the workout to see its sets and any replacements. **Prog → Strength → Swap History** shows the last three sessions for each substitute and rep range. This section appears after the first saved swap.

## How the data stays separate

Your setup notes, individual rest timers, display units and both racks are saved on this phone and backed up to your signed-in account. Check **≡ → Gym Backup** before changing phones. Wait for **Backed up**, or **No changes** if you have no custom settings. The separate workout indicator covers workouts and the current session.

**Export Data** includes local gym settings. Treat the file as personal. Uninstalling or clearing phone storage can erase changes that have yet to reach your account. See [Workout reliability](workout-reliability.md) for recovery, account storage limits and privacy.

Sessions keep the original training day and rep targets. A substitute has its own exercise key and a reference to the scheduled lift. The program uses that reference for planned sets and the existing muscle-group estimate. Weights, previous sets, lift history and records look up the exercise actually performed.

When a slot is split between movements, the active session retains the earlier sets. Review and save both use the same list of the actual movements. The workout counts every set once. Neither segment can earn a full-lift record from just its share of the sets. A complete substitute can improve its own previous best. It cannot change a program weight. The next workout is generated from the regular program.

The existing session and workout fields carry these changes. Earlier workouts need no conversion. Older app releases do not understand a new, unfinished split workout. Finish or preserve such a session before deliberately reverting to an older release.

## Verification

Run `npx tsc --noEmit` and `npm test -- --runInBand`. Use sample data for manual checks.

1. Pin a Bench note on Today. Restart and resume. Check that Incline Press and Machine Chest Press each have a separate note. Edit offline and check after reopening.
2. With a 45 lb bar and no 1.25 lb or smaller plates, try 187.5 lb. Check 185 and 190. Add a pair of 1.25 lb plates. Verify 45 + 25 + 1.25 per side and the actual logged value.
3. Resume a workout saved by the previous release. Log one Bench set and two machine sets, with a restart while offline. Reconnect and check for exactly three sets, two separate rows, and no record from that split.
4. Check **Return to**, **Undo**, discard, early finish and a complete workout. Confirm the next training day, previous weights, weekly totals, and the two separate history entries when a day has two workouts.
5. Check a small phone, metric weights, decimal input, a custom bar, a missing plate size and both the expanded and minimized rest timer.
