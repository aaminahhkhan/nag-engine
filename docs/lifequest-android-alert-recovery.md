# Reminder recovery and Android release gate

A study reminder could finish writing to the OS after its plan had been edited or discarded. The obsolete write now cancels itself before the queued replacement runs. When superseded during cancellation, the old pass hands off remaining work. Study sync waits for the already-started native permission check. For normal timed tasks, denied permission now reports that the tasks are saved and alerts need to be enabled, rather than silently returning success. No notification is scheduled after a denial. The adapter can schedule again after permission returns.

Verification: both TypeScript checks, 210 core tests, and five notification adapter tests with fictional data and a mocked OS. Tests include an in-flight stale write, interrupted cancellation, permission revoke/restore, duplicate prevention, and a failed write followed by recovery. No test here proves receipt on a physical device.

Android release gate: test a signed-in fictional account on an isolated Android installation. Allow and then deny notifications, schedule a task and study alert, lock the screen, check tray receipt and exact time, move/cancel an alert, restart the device, and check account isolation. No connected Android/emulator was available on this execution environment. Don't substitute a web preview or mock as evidence of tray delivery. See the [Expo SDK 58 Notifications reference](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/).

## Isolated native preview

The `internal-preview` profile in `apps/mobile/eas.json` targets an installable APK. It uses the package ID `com.aaminahhkhan.lifequest.preview`, leaving the existing build identity unchanged. It is not a Play Store configuration.

Before a cloud build, the preview needs its own EAS project/signing setup and test-only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` for a sandbox with a fictional account. Never use a live backend for reminder QA or put service-role keys in the app. No signed APK, cloud build, or store submission is implied by adding this profile. The signed preview must still pass the physical-device checklist above.

References: [Expo Android APK profiles](https://docs.expo.dev/build-reference/apk/) and [Expo app variants](https://docs.expo.dev/build-reference/variants/).
