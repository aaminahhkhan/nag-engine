# Realistic advice that respects the player's choice

Scope: existing C2/C3 whole-life plan advice and reviewed offline tasks, not passive reminders or a new reward system.

## Behavior

- Explicitly **Keep my plan** on a heavy-day review acknowledges that warning for the same profile date on this device. Later automatic Add reviews do not repeat the heavy-week check or fetch that weekly history once acknowledged. The explicit **Check my plan** action still refreshes the relevant history. Cancellation, closing, or editing a proposal is not acknowledgement.
- Independent, concrete task-history advice remains available: two consecutive comparable skipped occurrences give a small-start suggestion. A newer completed, pending, ambiguous, carried, corrected or incomparable occurrence breaks the sequence; no older cherry-picked warning. Protected time and actual date-specific capacity checks remain active.
- Connected review of a parked offline draft now uses the same advisory before preparing a new write. Draft creation and offline review still work without network; review does not send anything. An uncertain previously submitted receipt is retried exactly, never reinterpreted.
- The daily acknowledgement contains only version, owner and up to seven sorted profile dates. This private device record is owner-scoped and protected by CAS and web lock. Invalid/foreign bytes are retained, not overwritten; advice remains optional. It is included in the explicitly selected local-plans export and confirmed account deletion. No new server table, silent upload, AI service, reward or reminder.
- Explicit Keep still goes through current account, date/time-zone, record and revision checks. Stale peer edits cannot submit the old draft. An advisory is not proof that the task was completed.

## Evidence and boundaries

Exact local candidate: both TypeScript checks, 983 core tests / 176 files, 33 notification tests and 80 Python contracts. Three fresh authentic fictional-account browser tests (320/390/430) explicitly check no daily receipt on discard, exact Keep, suppression after cold reload, zero additional automatic weekly progress reads, one explicit refresh, independent C2 repeat, parked draft review and explicit import, separate owner, stale peer refusal, and preservation of a damaged receipt. Account archive/deletion regressions check the new local category at three widths. No production service or data, no account reward mutation. Actual screenshots include repeated-history and the reviewed parked draft.

The earlier exact commit 7e76dfd8 installed reminder job 160986338617 passed: real asleep task and study notifications, tray taps to exact original review with no automatic completion/focus credit, archive removes only exact scheduled alarm and restore does not rearm it. Artifact 17958761092 contains native evidence and alarm dumps (origWhen 1798352580000 and 1798353240000 before; only 1798353240000 after archive/restore). This is separate prior evidence, not the new daily pacing candidate.

New installed-device coverage is wired for heavy-day discard/Keep, cold process return, ordinary follow-up and checked parked offline draft; hosted results pending. Cross-device daily acknowledgement, passive daily advice, physical-device and real production-owner acceptance remain open. All 62 overall feature groups still require complete acceptance; this is a concrete review-lane increment.
