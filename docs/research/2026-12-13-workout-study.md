# Just Pull · What to borrow from leading lifting apps

13 December 2026 · Local preview · Sample workouts only

**Use Hevy as the main reference, Liftosaur for switching stations and StrongLifts for missed sets.** Keep Just Pull’s fixed program. The first change I would ship is simpler than a new feature. Make sure moving between lifts never changes what you actually logged.

## Why this matters

Imagine the bench is busy after set two of three. You want to check Incline Press while the rest clock runs, then finish Bench later. I tried that on copies of Just Pull’s workout screen with identical sample data.

| Action | Original | Preview |
| --- | --- | --- |
| Log a planned set | One tap starts a full-screen timer | One tap starts a small timer. Tap the time to enlarge it. |
| Go to Incline while resting | Dismiss the timer first. Bench can show a checkmark early. | Tap Incline once. The clock continues and Bench reads 2/3. |
| Revisit a finished Bench and tap Next | The screen offered set 4 of 3. Next actually added a fourth set. | Three sets stay logged. Next takes you to the unfinished lift. |
| Miss 190 lb for four reps | The old weight could stay on screen after the target changed. | The next set shows the 185 lb working weight. Undo restores the attempt. |
| Leave a lift unfinished | The summary could look complete. | Review shows what remains. Return takes you back to the lift. |

The extra set was a real change in the test log. I have no evidence that it happened in your workout.

## What I studied

I focused on strength apps because Just Pull already knows the plan. I compared how quickly you can log a set, how easily you can handle interruptions and whether one unusual session changes future targets. Google Play download bands below are cumulative Android figures from the published listings. They say little about active users or how well a feature fits.

| App and downloads | What I would use in Just Pull |
| --- | --- |
| [Hevy · 5M+](https://play.google.com/store/apps/details?hl=en-US&id=com.hevy) | **Main reference.** Show [past performance separately from the plan](https://help.hevyapp.com/hc/en-us/articles/34105442929943-Previous-Workout-Values-Vs-Routine-Values-How-to-Adjust-in-Settings). Allow a [change of order for today](https://help.hevyapp.com/hc/en-us/articles/38387296276375-Update-Routine-vs-Keep-Original-Routine) without rewriting the routine. |
| [JEFIT · 5M+](https://play.google.com/store/apps/details?hl=en_US&id=je.fit) | [Filling in last session’s numbers](https://www.jefit.com/features/log-track) saves taps. Just Pull should fill in today’s planned target and keep the previous result alongside it. |
| [StrongLifts · 1M+](https://play.google.com/store/apps/details?gl=US&hl=en&id=com.stronglifts.app) | Keep [one-tap logging](https://support.stronglifts.com/article/212-log-sets). Distinguish an attempted rep that failed from skipping a lift. Preserve each lifter’s rest settings. |
| [Strong · 1M+](https://play.google.com/store/apps/details?hl=en-US&id=io.strongapp.strong) | Later, try one [pinned setup note](https://help.strongapp.io/article/134-about-notes) per lift, such as the bench angle. |
| [Fitbod · 1M+](https://play.google.com/store/apps/details?hl=en&id=com.fitbod.fitbod) | [Adaptive exercise selection](https://help.fitbod.me/hc/en-us/articles/360004429814-How-Fitbod-Creates-Your-Workout) would compete with the fixed routine. Leave it out. |
| [Boostcamp · 500K+](https://play.google.com/store/apps/details?gl=US&hl=en&id=com.bpmhealth.boostcamp) | [Temporary substitutions](https://www.boostcamp.app/features/swap-exercises) could help later. First give each variation its own history so a machine press can’t earn a barbell record. |
| [Liftosaur · 100K+](https://play.google.com/store/apps/details?hl=en_US&id=com.liftosaur.www.twa) | Borrow the [set counts on each exercise](https://www.liftosaur.com/features/workout-screen) and [expandable rest clock](https://www.liftosaur.com/features/rest-timer). Leave out the program editor. |
| [MacroFactor Workouts · 100K+](https://play.google.com/store/apps/details?hl=en-US&id=com.sbs.train) | Later, [flag weights the available equipment cannot make](https://help.macrofactorapp.com/en/articles/305-understanding-and-using-smart-progressions) before the first set. |
| [RP Hypertrophy · 10K+](https://play.google.com/store/apps/details?hl=en-US&id=com.rp.hypertrophy) | [Feedback changes future set counts](https://help.rpstrength.com/hc/en-us/articles/43864695258903-Changing-Set-Number). That adds decisions to a program that already sets the volume. |

**Why Liftosaur is worth a look.** Its [809 GitHub stars](https://github.com/astashov/liftosaur) measure interest in the code. I tested the behavior directly in the [guest web app](https://www.liftosaur.com/app/). After I logged one bench set, switched to squats and came back, the bench stayed at 1/4 with the timer running. That interaction fits Just Pull even though the sample program differs.

**How I researched it.** I reviewed [Hevy’s published walkthrough and screens](https://www.hevyapp.com/features/track-workouts/) and the linked product guides. The hands-on competitor test was Liftosaur’s web app. I recreated the useful behavior independently in Just Pull. [Reverse Engineer Anything](https://github.com/morluto/rea) was unnecessary. I didn’t install it, download competitors’ native apps or reuse their code or artwork.

## How the preview handles your log

The plan answers what you intended to do. The set log answers what you did. The preview compares those two lists to decide what’s left, even when you move around the gym.

- **History** compares the same lift and rep target across up to three earlier sessions. Four-rep and eight-rep bench days stay separate.
- **Skip Lift** leaves the lift available for review. Reopening starts at unfinished work. Skips and the rest clock last only while the workout screen stays open.
- **Finish Early** saves the logged sets and advances the training day. Empty sessions cannot advance. I chose to award one record per lift only when every planned set reaches the required weight and reps without a failure. This changes how the preview scores future records. It leaves past entries alone.

## What is ready

The offline comparison runs the two workout screens using temporary sample data. Try **Busy bench** first, then **Finished lift**. Each version works independently. **Reset** restores both examples.

The preview passed 118 automated checks and 20 browser scenarios. Android’s app code packaged successfully. I checked the comparison offline at seven screen sizes. I haven’t measured the three-second logging goal with a person in a gym or tested a physical phone, vibration or cloud syncing. Before release, I would verify those on a separate test account, including closing and reopening mid-workout.

The original project has a verified local backup. That protects the app files. Your phone and cloud account hold your exercise data separately. In the current app, **Log Set** updates an open session and **Seal** puts a finished workout in **History**. Seeing it there confirms a local entry. It doesn’t confirm a cloud copy.
