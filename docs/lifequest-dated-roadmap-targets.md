# Dated project roadmap targets — 29 December 2026

Review parent `f85f8bee2f67dbf3f5ae19ec5659fc216d240e5e`. This implements the dated milestones component of the documented long-term project/learning vision. It is not completion of the whole feature register.

## User flow
Open a project card → Plan → Learning path. Add or edit a skill, lesson, practice, review or milestone; its target date is optional. Or tell X:
`Add learning steps to QA Portfolio: Lesson: Draft layout for 25 min | target: 2026-12-24; Milestone: Submit demo | target: 2027-01-05`.
Review the real selected steps and prerequisites before saving. Ask `Show my project milestones` for the earliest four open dated targets, with factual ready/waiting state and project identity. The project brief also includes the next target. No task, reward, alarm, automatic completion, or AI call is added. Targets are personal advisory dates, separate from booked study/task time and completion history.

## Integrity and UI
- Only valid calendar dates are accepted; blank dates retain the legacy undated shape. Reject new/edited targets beyond the saved parent deadline. If the parent later moves, flag affected targets without silently moving or deleting them. Flag an unfinished prerequisite with a later target. Completed/archived projects are excluded from open targets.
- Single edit retains the exact owner, day, zone, parent deadline and expected row; stale day or source cannot save. A peer web storage change while editing requires explicit cancel/reload and preserves the authoritative newer record. The existing account CAS is still the final guard. Batch review uses existing selected-step atomic save and prerequisite validation.
- The milestone query is reserved before generic project lookup (a project actually named Milestones remains accessible with explicit named-card syntax). Read-only replies validate the exact owner/day/card snapshot first. No claim is made about completion that has not been checked.

## Verification
Exact actual-credential fixture web export: `index-9e45b558ee3b3ca7d2c491c5c716c0b5.js`, SHA256 `d7858c30e3e322dd7c03fb19a55e8ae1df47a93e7248859586d78ccf112b6ecb`. Fictional accounts only, no production backend.
- Three real signed-in browser journeys at 320/390/430px: authored batch, choose steps/order, exact X read-only summary, invalid and after-deadline refusal, edit/clear/cancel/restore, check/undo without extra awards, cold restore, later deadline conflict. 430 also actual second-tab peer edit, explicit reload of newer target, synchronized fixture/profile midnight stale refusal, second-account isolation. No reward/task/network mutations or external calls.
- Six adjacent actual credential learning schedule and learning completion/status journeys at 320/390/430 passed, including named future dates, duplicate and lost-response retry, prerequisite/dependent undo, peer refusal and isolated owner. Nine distinct credential browser journeys total; actual 320px chat and 390px batch screenshots inspected.
- Core: 1,257 tests / 211 files. Notification: 34 / 3. Auth, native launch and partition fixtures: 75 Python tests. Both TypeScript checks, JS/Python syntax and diff checks passed.
- Added the dated target browser suite to hosted isolated QA. Extended the installed learning-phase journey to author target dates, verify both in review and after cold reopen, query X and retain zero Coins. Exact hosted/native run and real signed-in owner/physical device acceptance remain pending; no APK release, main, private preview, or production changes.
