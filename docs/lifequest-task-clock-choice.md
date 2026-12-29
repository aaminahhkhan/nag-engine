# Clarifying the time of a new task in Chat with X

When an otherwise precise task, reminder, or practice-routine request has only one unresolved 12-hour clock, X asks which of two exact times the owner meant. For example:

- “Add task: Prepare Grade 10 test tomorrow at 7 for 25 minutes | important | effort: 4”
- X keeps the title, date, duration, importance and effort and offers **7:00 AM** and **7:00 PM**.
- Selecting one button or typing the exact period/matching clock opens the existing task review. The owner still has to confirm and save. No task or reminder exists before that explicit save.
- Selecting Not now, sending an unrelated message, leaving the room/chat, switching account/date/time zone, backgrounding the app, or waiting two minutes discards the transient choice. A bare “yes” or number is insufficient. Unsent composer content survives the button choice.

This uses the same canonical task parser twice with explicit meridiems; both parsed drafts must agree on all non-clock fields. Explicit 24-hour or AM/PM requests, invalid time/date, mixed commands, conditional reminders and ambiguous medication-like requests retain the existing handling. A recurring practice request retains its cadence; an ordinary reminder retains the intended reminder flag. No additional store, model call, timer alarm, points, or business write is introduced by the clarification itself.

## Verification

- Credential fixture is fictional, loopback-only and refuses unknown writes. Browser tests exercise actual app routing, real task review and one explicitly confirmed save, readback in Agenda, retained input, refusal, cancellation, expiry and account/route isolation.
- Both choices have at least 44px touch targets. Existing task reminder, timed creation, batch creation and Agenda visual journeys are regression checks.
- Native smoke now includes typing an ambiguous request, selecting the exact PM option, reviewing date/time/duration, and cancelling. The installed and physical owner-device results are separate evidence, not implied by browser export.
- Main, private preview, production and other repositories are outside this checkpoint.

### Local evidence — 29 December 2026

The exact web bundles used for testing:
- Credential: SHA-256 `4457f439fa9da882c4a6c06dfb9438add6ed8c229b06389de5df56dff515faa1`.
- Synthetic: SHA-256 `e83a24a6e465acd68a4a40880fd69b00fca841d30b75e2a187b11c827c34e4ae`.

Actual credential AM/PM review and ordinary reminder regression passed at 320, 390 and 430 CSS pixels (six journeys). The broader synthetic timed-task journey passed at the same three widths. Both TypeScript checks, 1,304 core tests across 216 files, 34 notification tests across three files and 112 isolated Python fixture/partition tests passed. Inspected actual choice and reviewed editor screenshots; their test fixture intentionally uses the example date 24 December 2026.

Android Hermes export passed (SHA-256 `1c6c28c2fd1ee80a820b204d46bc76501b44d830c0fba26496e4304e31e385da`). The first export attempt could not create the default Expo home within the writable sandbox; rerunning with the dedicated Expo-home directory succeeded. This is package/export evidence, not an installed-device test.

The three-width synthetic batch recovery regression also passed after synchronizing its reload with the same observable timed-task readiness used by the UI. Its initial 390px run reached the clarification before asynchronous calendar recovery was ready; the conservative app refusal was correct. The updated test waits for the existing timed-task action to become enabled and retains the exact choice/no-write, stale-date, lost-response and account-isolation assertions.

The corrected all-eight-source Timeline/Study visual contract passed on the exact synthetic bundle at all three widths too. Final browser evidence is 15 journeys (6 credential + 9 synthetic), with the new clock choice and all previous no-premature-write assertions intact. Installed/hosted and owner/physical-device acceptance remain pending; the application is not declared release-complete.
