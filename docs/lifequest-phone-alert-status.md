# Phone alert status, saved controls and delivery eligibility

## Reproduction and design

Previously, the Settings → X reminders & tone section showed the browser's generic note and on the installed app only an explicit Allow phone alerts button when reminders were already on. A changed switch looked like the active setting even before Save. There was no view of actual current phone permission or separate Android notification channels. The browser baseline at 2799b2d was observed at 320, 390 and 430 px.

The real Settings route now distinguishes:
- the last confirmed account switch and the current unsaved draft;
- browser-only status, OS permission-needed, OS-blocked, limited iOS authorization and unknown read failures;
- Android task/study/protected-care channel and separate medication channel, each read independently (allowed, blocked or unverified);
- intentional permission request (when the saved and draft X switch are both on) versus a read-only Check phone alerts and direct phone-settings action for blocked channels/permission.

The status is read when the section opens and again after returning to the app. A return during an in-flight read requests a fresh snapshot. The device read never initializes channels, requests permission, reads private notification payloads, changes account data or schedules/cancels alarms. It does not claim a future alarm exists or that the OS delivered one. Medication stays independent of X's saved switch. In the browser, no native permission action is offered. Blue data, sage allowed, gold blocked/needs review, and neutral unknown states use text in addition to color; buttons meet the existing 44 dp minimum and the Save footer remains reachable.

Android's Expo permission response can report a granted runtime permission and a denied notification-manager status simultaneously. The shared scheduler eligibility now refuses that combination; task/study queues are reconciled away, with no repeated prompt and a valid grant can restore the intended schedule. The screen reports the manager denial rather than treating the runtime grant as proof of delivery.

## Candidate and verification

- Parent: 18c32ebe82e285f2ca880b3de8529bb43ba5d51b (preserve sibling paper-star consistency patch).
- SDK 58 notifications docs and installed type/source reviewed; no new dependency or native module.
- Final isolated web bundle: `index-59e3a7afea885d09bc216e5d0b50021c.js`, SHA256 `958d8b8c9188d34f9dc225c1c19a33675d4dcea6b9ef6a4abad01d102a27ad73`. Actual 320, 390 and 430 px grouped Settings journeys PASS, including saved/draft states, no browser permission action, exact peer comparison, stale edit refusal, retry, quiet-hour validation, navigation and fixed Save. Screenshots inspected at every width.
- Actual credential loopback bundle: `index-37a6004d116883c3342d6719de6c3f6f.js`, SHA256 `1e55051b078b84137ee3707748e18e023417db1fd0685a6e9028e56f06d010da`. Actual wrong-password rejection, real credential sign-in, saved off vs draft on, no write until Save, actual quiet-hour validation/save/clear/reload, fresh account, task completion/undo, account switch and durable logout PASS at 390 px.
- Both TypeScript projects; 910 core tests (166 files); 28 notification/recovery adapter tests; 41 Python synthetic fixture and native phase/launch tests plus syntax checks. Mocked device reads cover granted and separate blocked channel, unknown/missing/failed channel, runtime manager denial, askable and blocked permission, limited iOS, unavailable device and web; mock scheduling tests cover denied manager despite runtime grant, cancellation, recovery and no prompt.
- The installed signed-in account QA now explicitly revokes and grants the isolated emulator app's Android notification permission, checks the actual Settings labels for denied/allowed and both channels without changing the fictional saved X switch or existing account settings, and restores the prior permission state. Exact hosted native execution remains pending.

No production account, device permissions, schema, main branch or private preview changed. Physical phone settings/channel changes, Do Not Disturb, exact-alarm policy, vendor power management, actual tray delivery, iOS behavior, and owner visual acceptance still require device verification. No security/privacy or release claim follows from the browser/mock results.
