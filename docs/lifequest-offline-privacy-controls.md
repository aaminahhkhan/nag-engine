# Privacy controls that remain available when the account service is offline

**Branch:** existing consolidated review branch, PR #22. No server schema, production records, paid AI, main or private preview changes. The same account-owned storage controllers are used; this does not add a second permission store.

## What changed

- The normal Privacy checkup now separates the verified account-wide X reminder setting, this device's four selected categories, and actual OS permission. It never equates a selected category or a web preview with delivery. Direct actions open the existing permission/reminder settings, device categories, or optional Android one-app usage control. The app-use entry returns to Privacy (including web reload and native Back), never reads app activity or starts a session on entry, and preserves the ordinary Promises route.
- A cold returning signed-in owner who cannot reach the profile service now finds **Your data & privacy** beside the other first-screen offline tools. Device-only AI settings, alert categories and phone permission remain reachable without a loaded server profile. An unverified account-wide setting is labeled unknown, not off or on. The existing saved-chat view supports exact reviewed opt-out/deletion, while the existing export and cloud/deletion protections remain independent. Device controls do not change the account switch, stored task times, meds, wallet or Trust. Reconnection preserves the device choices.
- The native permission panel offers direct OS settings navigation even when permission is currently allowed, so a user can choose to turn it off; no automatic permission change. The OS app-wide notification permission can also affect medication delivery, unlike the four LifeQuest category switches.
- The browser's guarded private-memory editor now also restores its actual hash after a blocked navigation from Privacy; keeping an unfinished draft cannot leave the address pointing at a different screen. Existing confirmation and storage guards remain.
- Explicit **Check paused phone alerts** and the existing failure retry now re-read exact saved preferences and re-run only the currently paused categories. A resolved cancellation call is not considered definitive: the native adapter reads the actual scheduled identifiers back, fails on a remaining target, unreadable queue or retired owner, and never removes medication/snoozes or unrelated categories/tray contents. Web explicitly states that it cannot verify the phone queue. Malformed settings remain byte-exact unless the owner explicitly resets all four to paused. The existing personal export can preserve an unreadable preference record before reset.
- Visual hierarchy: the new privacy shortcut fits the existing two-row offline entry at 320/360/390/430 without moving its primary Task drafts action. The standalone category view reuses the existing controls on a genuine light paper surface with tested heading contrast, not dark text on the dark route background. Permission and category review are progressively disclosed in the checkup, with independent state labels and 44px targets.

## Reproduced independently on the preceding exact commit

At 320/390/430, actual fictional sign-ins reproduced both missing paths: (1) refusal to leave an unfinished private memory restored the editor but the browser hash remained `#/agenda`; (2) after disconnecting the isolated profile service and cold reload, the normal returning-owner offline screen had no privacy entry or Settings control, and even directly navigating to Privacy could not open the existing local-AI setting. Saved bytes remained unchanged. The predecessor was `6874525b5a4bc80e8044aaa881ffcfe74594ecc3`.

An intermediate real 430px screenshot of the new standalone category route also exposed dark green/dark text against the night background because the shared section had lost its normal Settings paper parent. The final route supplies its own paper surface and the phone-width browser test asserts at least 4.5:1 contrast. An early intermediate browser test exposed the new actions' arrow glyph joining their accessible names; explicit labels corrected this, without weakening the entry tests.

## Evidence and remaining gates

Actual fictional-account screenshots (not mockups):
[before at 320](evidence/offline-privacy-controls/before-320.png) · [after at 320](evidence/offline-privacy-controls/after-320.png) · [after at 360](evidence/offline-privacy-controls/after-360.png) · [intermediate contrast problem at 430](evidence/offline-privacy-controls/intermediate-contrast-430.png) · [corrected paper at 430](evidence/offline-privacy-controls/after-contrast-430.png) · [offline paused selections at 390](evidence/offline-privacy-controls/offline-paused-390.png) · [saved off states at 390](evidence/offline-privacy-controls/offline-optout-390.png) · [web app-use access at 360](evidence/offline-privacy-controls/usage-360.png).


[Connected reminder/device distinction at 390](evidence/offline-privacy-controls/online-checkup-390.png).

Exact final export SHA-256 values:

| Artifact | SHA-256 |
|---|---|
| Credential web, isolated HTTP auth | `73d21ea3b6256849b23f84df2047d3773be8c29c3e3407c430fa72dec3038a43` |
| Synthetic signed-in web | `d978a24b9a9cd7f25a0bbe7864512df9fb64ae1009a3226fa16ac6a85c7b2c60` |
| Explicit offline-fixture web | `a1e8786a87359bdecec75e2329d48fe9f4d14a27b847a6741c3dab7372d322cd` |
| Signed-in QA Android Hermes | `5ad55f5971050cd66b3c12c63a41ab96de7ca2014233339edd91045b6c54a897` |

Both TypeScript checks passed (core source unchanged; final mobile check after the visual/permission-link correction), all 1,656 core tests across 279 files, 50 notification/adapter tests across four files (including OS-cancel-returns-success-but-still-queued, readback outage, stale owner, unchanged medication and other categories), 168 Python fixture/partition/native-harness tests, JavaScript syntax and diff checks. Credential manifest 182 and 183 were appended without changing the previous 181 groups; partition planning passed. Android route, actual OS queue retry and native Back scenarios have been **authored**, not yet run on the new installed APK; Hermes export is only build evidence.

**44 distinct final phone-browser scenarios passed** (only final exports counted; six predecessor reproductions and intermediate repeats are separate):
- 26 actual fictional sign-in/HTTP fixture journeys: four widths each for the new cold-offline privacy journey and direct privacy-device control journey; 320/390/430 for the existing privacy checkup, task reminder review, complete cold offline detail/reconnect/lost-response workflow, memory consent, prayer alert selections, and Settings conflict. Actual device-only opt-outs, private draft preservation, exact corrupt-byte download before reset, independent account defaults, no unexpected writes/leaks or external calls, exact saved readback, and four-width heading contrast were checked.
- 12 synthetic signed-in journeys: account archive, focused memory, saved device chat, and offline Agenda, each 320/390/430.
- Six explicit fixture journeys: selected app-use control/receipt/revocation and isolated offline guest entry, each 320/390/430. These are browser fixtures, **not** actual device usage or delivery evidence.
- The intermediate expanded owner suite passed 25 actual credential journeys before the final paper/permission-link correction; the final 26 were then rerun on the exact final export.

Hosted status before push: preceding 6874525 and a49205c all four queued; 06abaad ledger passed (53086300003), Agenda in progress (53086299972), other two queued; 846959a ledger passed (53083965601) other three queued. No hosted jobs were cancelled. All real deployed backend/auth and RLS, installed exact new Android journeys, true paired Windows/phone use, physical owner acceptance and full 62-group release gates remain open.
