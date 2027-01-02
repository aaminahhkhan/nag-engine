# LifeQuest: reviewed study reminder changes from X

Scope: issue #7 (37, 40, 41, 58) and acceptance groups 22–26, 37/39–41/58/62. This is a new way to edit the **exact saved study reminder**, not a second notification scheduler or a new task.

## What the user can do

- “Change study reminder for Routing | Networks exam | tomorrow to 12:30”
- “Turn on reminder for my study session Routing tomorrow”
- “Turn off study reminder for Routing | Networks exam | tomorrow”
- “Edit study reminder for Routing” (choose/edit the alert in the ordinary editor)
- Study Quick actions → **Edit a study reminder** fills the composer without sending. The existing read-only diagnosis can open **Edit this study reminder** for its selected, unfinished block.

A named study scope is required. Multiple exact matches show actual saved exam/date/time and require explicit choice. The editor shows the selected topic, exam, date, planned minutes, Agenda visibility and current start/alert; a command proposing a new clock fills the draft only. The shared StudySessionForm is used in a constrained reminder-only mode. You can turn the alert off without clearing the study clock, or explicitly set a new clock. As with the ordinary study editor, the alert and the study start share a clock: changing that clock moves the study start, not the date or duration. No permission prompt is requested by this edit review. The actual phone reconciler still owns registration and settings. A saved alert is not proof of delivery.

## Correctness

The same study choice reader, current owner/day/profile-zone/Card source, local stored bytes, and existing `useProjectCards.write` CAS are used for display, duplicate selection and the explicit save; changing the exact saved plan while the review is open invalidates it. No generic yes, inferred topic, unsent draft, unverified clock, completed/past-date/archived card or cross-owner request can create an alert. A time that elapses today may have its alert turned off while the original start stays saved; an elapsed time cannot be enabled again. A legacy reminder-only unique clock is retained when disabling; an ambiguous/inconsistent clock is refused rather than losing it. Setting the same existing alert is a no-op, including legacy unique clocks. The core validated `updateStudySession` path edits only the two clock fields and preserves the original row identity, chapter, method, minutes, date, optional Agenda visibility, other cards and all rewards. The query is redacted from saved chat draft/history (generic label) and the local model wrapper.

## Reproduced gap

Actual credential bundle from `de3f5c2be3550f9af83ff4e7d0b280a29409f7bb` at 320/390/430: authored real saved study sessions through the normal Cards interface; “Change study reminder for Routing | Cedar edit exam | tomorrow to 12:30” produced a generic X fallback, no exact edit and no saved mutation. The independent Room lane advanced the shared review branch to `3b1c25640b157f629e67b8c15c5dd37862634308` (tree `db74998e240c74d80ddec86b505462f18ea1839b`), changing only RoomLivingPanel, XRoomScene, useRoomLiving and roomIdleBrowserSmoke; fast-forwarded without conflict and retained the study work. The combined final source is tested on that sibling parent. No Room source changed by this feature.

## Actual phone-size screenshots and tests

- [390px preceding generic fallback](evidence/study-reminder-edit/baseline-390.png)
- [320px exact proposed time and primary review action](evidence/study-reminder-edit/edit-proposal-320.png)
- [390px turn off the alert, keep 12:30](evidence/study-reminder-edit/disable-review-390.png)
- [430px exact saved block editor](evidence/study-reminder-edit/edit-proposal-430.png)
- [390px refusal after another tab edits the saved block](evidence/study-reminder-edit/stale-390.png)
- [320px ordinary Cards cold read, persisted 12:30 without alert and elapsed 12:00 clock retained](evidence/study-reminder-edit/cold-read-320.png)

All three final aligned actual credential edit journeys pass. They author ordinary cards and study rows, verify duplicate selection and generic yes refusal, cancellation, one exact clock save and opt-out, pre-filled enable on a clock-only block, untimed enable needing a chosen future clock, read diagnosis → same ordinary editor, completed/past/unmatched refusal, actual saved bytes, cold Cards read and no remote writes. 320 advances the browser from 11:00 to 12:30, disables a genuinely elapsed 12:00 alert without losing that start, refuses re-enabling the elapsed clock, and checks private query/draft history. The first exploratory 2-hour advance also reached the fictional fixture token's exact expiry during cold reload; this fixture does not implement refresh, so the final 90-minute advance preserves the elapsed condition and the valid credential for the independent reload check. 390 performs a peer storage edit and verifies that the attempted stale save changes nothing. 430 selects using keyboard and verifies separate-owner refusal after cold read. Intermediate v2 credential journeys also passed; final v5 aligned with the sibling Room commit and strengthened the explicit enable and elapsed scenarios. The small late fix for enabling a legacy already-saved unique alert keeps it a no-op; final unit and full core tests pass.

Exact SHA-256 artifacts:
- aligned final credential web: `37867ea870585cfc4ccf1c261b1ff0743e8b1b1cbef7d5c03b7da0aa75fcd3d8`
- aligned final synthetic web: `20d3a72c72d1f714dc819c45631fedad5badc77d8cebb9f2d05b9024f292bdd4`
- aligned final Android Hermes: `5f1174c5441b461999bd16008e586a3ed820c40b1a37e772f2af9ff78e67b8e5`
- aligned offline room QA web: `6d1eb6c555d29243050e1a0563fe4cd968043a65e2bf17ecd01445ab8dcbdbf8`
- append-only credential manifest (178 groups): `e2fc7f79059738ec9a25c8748500b4b78d9c6ed0d69e2ccd04e14c194c8a14f3`

## Final aligned verification

24 distinct final phone-width browser journeys passed: 15 actual credential journeys (the new study-reminder edit, existing saved study-reminder diagnosis, project archive/restore, ordinary task-reminder diagnosis and chapter practice evidence) and nine synthetic journeys (Quick actions, ambiguous study clock review, quiet study slots), each at 320/390/430. The same prior three baseline journeys reproduce the missing edit; 15 intermediate actual credential journeys passed before final alignment. The final core suite passed 1,644 tests / 276 files, mobile notifications 49 / 4 files, Python fixtures/phase policy 168, both TypeScript checks, appended manifest group 178, browser/native syntax, and exact diff checks. Signed-in web, synthetic web, Android Hermes and offline-room QA bundles exported. The new installed smoke is authored against the real previously booked chapter: diagnosis → actual editor → cancel, explicit 21:00 proposal → cancel. No installed Android result or OS delivery is claimed.

Sibling Room integration: exact final RoomIdle suite passes, including furniture keyboard/touch on both room sides, retry preserving unreadable or verified history, ordinary curtains/ambient history, and pre-existing nap/mic/window/keyboard cases. First full exact RoomActivityTouch run failed at the pre-existing plane-table fixture's line 964, “Uses the original painted foreground cutout” (reads `img.currentSrc` immediately after flight appears). The unchanged isolated table function was rerun against the same exact combined room bundle and all four original cases (320 normal, 390 normal, 430 reduced, 640 normal) passed. The complete unchanged full-suite repeat then passed all original cases, including the exact foreground cutout checks, both drawer hit-through assertions, and 320/390/430 final rain/plane/stars/letter/curtain/jar/tea loops. This does not establish a deterministic repair or root cause. Room source ownership remains with the dedicated Room lane; no Room assertion was changed or waived.

Actual local logs under `../lq-study-reminder-edit/`: `baseline-*.log`, `v5-final-*BrowserSmoke-*.log`, `*BrowserSmoke-v5.log`, `core-v5.log`, `notification-v5.log`, `python-v5.log`, `core-ts-v5.log`, `mobile-ts-v5.log`, exact export logs, and  `room-table-exact-v5.log`, `roomActivityTouchBrowserSmoke-v5-repeat.log`. All hosted exact-head checks, installed phone and physical-owner acceptance, private preview and all 62 release gates remain open.
