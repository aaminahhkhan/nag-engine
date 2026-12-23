# X chat: reviewed multi-task capture

Owner goal: X should help manage real responsibilities naturally, with a usable rule-based path even when no model is configured.

## Entry and behavior
- From Chat with X, choose **Draft several tasks** or enter `Add tasks: Read notes for 20 minutes; Check tests and marks`. This deliberately accepts an explicit list, not a speculative split of a compound title.
- Review up to eight tasks: choose rows, edit names, set actual dates (profile-zone today by default), estimated minutes, effort 1–5 and priority. Times/reminders are not inferred; unclear scheduling language prompts a clearer list or Agenda. Confirming creates one-off tasks only. No tasks are marked complete and no XP, Coins or reminder permissions are granted.
- A damaged local recovery copy is left untouched. Before the first network write, the exact confirmed payload is saved under the signed-in account's local key. After an ambiguous result, only a retry of that same payload is permitted; it survives reload. The user may check Agenda, retry, or deliberately close the recovery copy after a warning. No remote task is deleted when closing it.
- The new RPC locks the account/request key and calls the canonical task creator inside a single transaction. It rejects wrong accounts, changed retries, invalid inputs and out-of-range dates for new writes. A successful retry returns original IDs. It stores only a payload fingerprint and canonical IDs in the private receipt (not a duplicate copy of task text), and account deletion cascades receipt removal. Local account-deletion cleanup is a separate release gate.

## Verification
- Core parser/validation, both typechecks, notification adapter and browser integration are included in regular checks.
- Isolated PostgreSQL runtime executed the actual versioned task creator and batch migration: unauthorized/anonymous/cross-owner rejection, cooldown, rollback on second bad row, exact replay, conflicting payload rejection, date range, separate account, no client receipt read, no rewards or scheduled times.
- Real Chromium synthetic sign-in at 320, 390 and 430px: mixed explicit list, malformed date does not write, editable effort/duration and deselection, response loss after the mocked server created tasks, reload/other-account recovery separation, exact retry, today/future entries in Agenda and discard without transmission. Inspected 320px screenshot and adjusted the effort row for all five 44px targets.
- Prior exact 91edf3a Android emulator run successfully tapped the real medication tray child and opened the precise saved target. That is not physical phone verification and does not establish native batch UI acceptance.

## Remaining gates
No production migration or private preview publication. Exact combined hosted test results, physical native UI, real signed-in cross-device flows, day-boundary retries on real devices, user review and the remaining 62-group acceptance register stay open.
