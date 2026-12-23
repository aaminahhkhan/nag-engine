# Reminder recovery and Android release gate

A study reminder could finish writing to the OS after its plan had been edited or discarded. The obsolete write now cancels itself before the queued replacement runs. When superseded during cancellation, the old pass hands off remaining work. Study sync waits for the already-started native permission check. For normal timed tasks, denied permission now reports that the tasks are saved and alerts need to be enabled, rather than silently returning success. No notification is scheduled after a denial. The adapter can schedule again after permission returns.

Verification: both TypeScript checks, 210 core tests, and five notification adapter tests with fictional data and a mocked OS. Tests include an in-flight stale write, interrupted cancellation, permission revoke/restore, duplicate prevention, and a failed write followed by recovery. No test here proves receipt on a physical device.

Android release gate: test a signed-in fictional account on an isolated Android installation. Allow and then deny notifications, schedule a task and study alert, lock the screen, check tray receipt and exact time, move/cancel an alert, restart the device, and check account isolation. No connected Android/emulator was available on this execution environment. Don't substitute a web preview or mock as evidence of tray delivery. See the [Expo SDK 58 Notifications reference](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/).

## Isolated native preview

The `internal-preview` profile in `apps/mobile/eas.json` targets an installable APK. It uses the package ID `com.aaminahhkhan.lifequest.preview`, leaving the existing build identity unchanged. It is not a Play Store configuration.

Before a cloud build, the preview needs its own EAS project/signing setup and test-only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` for a sandbox with a fictional account. Never use a live backend for reminder QA or put service-role keys in the app. No signed APK, cloud build, or store submission is implied by adding this profile. The signed preview must still pass the physical-device checklist above.

References: [Expo Android APK profiles](https://docs.expo.dev/build-reference/apk/) and [Expo app variants](https://docs.expo.dev/build-reference/variants/).

## Repeating task regression

The native reminder reconciler now identifies reminders by the dated occurrence, not just the task. When today’s routine is marked done, its own alerts are removed without deleting tomorrow’s. The next day’s routine occurrences are prepared while opening or refreshing the app so tomorrow’s alert can be scheduled before the app is closed overnight. The developer screen uses the same reconciliation path and settings as Agenda. This does not promise alerts indefinitely without reopening the app.

Add to device QA: create a 25-minute daily routine at a near-future time. Move or edit a separate timed Agenda task, then check its old alert no longer fires and its replacement appears at the right time. Mark today’s routine done; verify its follow-up does not fire and that tomorrow’s reminder still arrives with LifeQuest in the background. Delete the routine and verify its remaining alerts are canceled. Keep the study reminder active throughout as a control.

## Exact medication slot and snooze identity (December 23)

- Opened reminders show only the original date/time and saved item, not all of today's doses. A late notification cannot mark today's slot. Past/paused entries may be corrected without a new snooze; deleted, malformed or future targets show no recording controls. Opening from history uses the same exact-slot view. Profile date must be available before recording or scheduling.
- Snooze IDs include the reminder, date and time; multiple times for the same item are independent. Recording an outcome only affects that slot and cancels its snooze; explicit re-snooze replaces that slot's alarm. Pause, expiry and stale/malformed snoozes are reconciled; already-recorded slots do not receive a regular duplicate alert. No dose advice or rewards are introduced.
- 414 core tests and 19 mobile adapter/recovery checks pass; both typechecks pass. Synthetic signed-in browser verifies correcting a prior evening record without changing today's morning/evening records, preserving the audit history and returning to today. Existing native tray control passed for a current slot at a731403; extended isolated Android QA now includes a real delayed OS notification for a fictional paused prior-day slot. New emulator run and physical-device verification remain pending.

### Restore and manage existing schedules

Pausing a reminder previously removed it from the screen with no way to resume. Today's active list is now separate from saved paused, future and ended reminders. Each saved schedule displays its original dates, times and source; pause/resume preserves the same ID, dose, times and all outcome history, and resuming explicitly requests alert access when needed. A future schedule can be paused or resumed without allowing today's recording actions. An ended reminder cannot be restarted through a resume shortcut. 420 core tests, 19 mobile adapter/recovery tests and both typechecks passed. Signed-in synthetic browser verifies current pause/reload/resume, preserved correction history, future pause/resume and ended controls, on phone-sized viewports. Physical-device verification is still open.
