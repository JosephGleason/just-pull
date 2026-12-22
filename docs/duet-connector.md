# Just Pull in Claude and Duet

**Why** · You can ask Claude, and Duet through it, about your training ("what's my next workout?", "how is my bench going?") and have it update a few numbers for you, without opening the app.

## Connecting

1. In Claude, signed in to the account you use with Duet, open **Settings → Connectors → Add custom connector**.
2. Name it **Just Pull** and paste this address:

   ```
   https://just-pull-connect.vercel.app/mcp
   ```

3. Press **Connect**. A Just Pull page opens. Sign in with your Just Pull email and password, check that it names Claude, and press **Allow access**.

The same address and steps are shown at <https://just-pull-connect.vercel.app>.

## What Claude can do

| It can read | It can change |
| --- | --- |
| Today's place in the program and the next workout with weights | Body log: add, correct or remove a reading |
| The next five workouts | A lift's working weight |
| Workout history, set by set | A compound lift's jump per cycle |
| Every lift: working weight, cycle goal, best estimated one-rep max | Nutrition details (age, height, weight, activity, goal) |
| Progress on one lift over time | Default rest times |
| Body log and lean mass | The place in the program (cycle, week, day) |
| Nutrition details and daily targets | |
| A weekly summary | |

It does not log workouts. Sets are logged in the app while you lift, where finishing a workout also judges cycle goals and moves the program on.

Weights are given in the unit you chose in the app. Every change follows the same limits as the Settings screen, and the reply says what was saved.

## Taking access away

- **In Claude:** disconnect or remove the connector under Settings → Connectors.
- **In Supabase:** Authentication → OAuth Apps lists every app that has registered. Deleting one cuts it off.

A pass already handed out keeps working for up to an hour after access is withdrawn. After that it cannot be renewed.

## How it works

Three parts, each doing one job:

- **The approval page** (`connector/web/`) is where you sign in and press Allow. It is a plain web page with no tracking and keeps nothing in the browser.
- **The connector** (`connector/server/mcp.ts`) is the address Claude talks to. It checks the pass on every request, fetches your rows, and hands them to the rules.
- **The rules** (`src/connector/core.ts`) decide what each answer says and what each change may do. They import the app's own files (`src/targets.ts`, `src/layoffReturn.ts`, `src/program.ts` and others), so Claude and the app always agree on the next weight.

Supabase issues the pass and the database checks it on every row, so a pass for one lifter can never reach another lifter's data. The pass gives the approved app the same reach as the lifter's own sign-in, which is why the approval page says "read and change".

## Changing it

The connector is packed into one file and published to the Vercel project `just-pull-connect`.

```bash
cd connector
npm install        # first time only
npm run deploy     # pack and publish
```

Run this again after changing any training rule that `src/connector/core.ts` uses, or Claude will keep quoting the old rule until you do. The phone app's own updates (EAS) do not touch the connector.

Checks before publishing:

```bash
npx jest src/__tests__/connectorCore.test.ts   # the rules
cd connector && npm run check                  # the server's types
```

These Supabase settings must stay as they are (Authentication section of the dashboard):

- **OAuth Server:** on, with dynamic client registration on and Authorization Path `/oauth/consent`.
- **URL Configuration → Site URL:** `https://just-pull-connect.vercel.app`. Account emails (confirm email, reset password) open this page too.

If the site ever moves to a new address, change the Site URL, the address in `connector/web/index.html`, and the connector address in Claude.
