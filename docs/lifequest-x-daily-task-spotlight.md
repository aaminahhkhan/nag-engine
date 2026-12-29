# X's daily task spotlight

## User journey

Before: “Which important tasks do I have left today?” on the actual signed-in review build produced a generic clarification and offered optional local AI. Finding the answer required manually leaving Chat and applying filters in Agenda.

Now X can show the actual current saved tasks, for example:

- “Which important tasks do I have left today?” — pending tasks marked Important/Urgent by the owner.
- “Which tasks did I finish today?” or “Show completed tasks” — checked records only.
- “Show skipped tasks today” / “Show open tasks today” — the exact separate statuses.
- “Show light-effort tasks” — open tasks with saved effort 1–2.
- “Show short tasks” — open tasks with saved estimates of 25 minutes or less.
- “Which tasks need details today?” — open tasks lacking a valid estimate or with an unresolved saved clock.

Chat → Quick actions → Tasks → Find tasks by status or priority also fills an editable example. A request shows a focused paper panel with the verified profile date, exact count, up to four actual matching rows, saved duration and clock labels, and the number of remaining rows. The owner can open the complete matching Today filter or dismiss the panel. This is a view, not a recommendation that time is free. Future or historical requests and combinations with mutating commands are not guessed or flattened into Today.

## Correctness

Task spotlight uses the existing Agenda status/work filters and urgent-first ordering, not another planner or storage model. It only works with the current verified owner/profile day/zone and fully loaded live calendar; duplicate IDs, wrong-day/malformed results, offline data, open reviews, or stale account scope fail closed. A valid empty list is distinct from an unavailable snapshot. A new message, route leave, background or day/account/zone change closes the transient view. The read-only panel shows current rows if the same valid snapshot changes. The route rechecks the scope and readiness before opening Agenda and refuses to discard an unsent composer message.

Identical task titles receive a display-only entry ordinal derived from all current saved occurrence IDs, independent of status, clock, urgency or filter. Both X and Agenda display the same ordinal. Original title, occurrence identity and canonical controls are unchanged; explicit check/undo acts on the actual selected occurrence. The full Agenda progress and wallet counts stay unfiltered. The filter is not persisted or carried to an unrelated entry or new profile day. Back returns to Chat for the explicit handoff.

No model, task, alert, schedule, XP, Coin or Trust write is caused by opening a spotlight or setting a filter. An explicit check or undo in the existing Agenda remains an ordinary canonical action. A read of today's tasks does not imply anything about protected commitments, study sessions, prayer windows, or availability.

## Verification

Actual local earlier 390px credential review build and screenshot reproduced the missing natural query. The final tests include 320/390/430 real credential fixture journeys and the existing synthetic daily task filter, offline recovery and quick-tools regressions. Native chat-tools now checks the read-only route, actual selected radio and return to Chat. Browser, local export and installed Android evidence are recorded separately; full physical/owner release acceptance is not asserted.

### Local evidence — 29 December 2026

- Exact final credential web bundle SHA-256 `b49f342eb20f758787366c06dfd2960f8ca179bc422ae658593174de47ab0e3a`.
- Exact final synthetic web bundle SHA-256 `15f9b498401c55474eb004aa667a3c2465176c5c21c8440231b308889520ea38`.
- Android Hermes export after final source edit SHA-256 `a244599a85e4af6324a4ae321729b954eec9573c1df1b82c389575127a46c1da`; export evidence, not installed-native evidence.
- Both final TypeScript checks, 1,308 core tests / 217 files passed. Unchanged notification tests (34 / 3 files) and updated fictional fixture/partition suite (113) passed. Exact final 320/390/430 screenshots inspected; same-day duplicate entries visibly retain their own ordinals in the existing Agenda. A settled occurrence with an unverified wall clock is labelled as such rather than told to repair its clock.
- An intermediate 430px test intentionally loaded the strengthened unsent-message expectation against the older export that did not yet contain that guard; the next exact export reran that assertion successfully. No assertion was dropped.

Exact final new credential journey passed at 320/390/430, including the template without automatic send, complete list handoff and clear, open unsaved-draft protection, unsent composer retention, explicit completion and undo of one specific same-title entry (other entry unchanged), other account empty view and profile-day rollover. The existing synthetic Agenda filter journey also passed all three widths on the exact final synthetic export.

Exact final synthetic offline recovery passed all three widths: the cached task list remains read-only, X refuses the spotlight without offering AI, and existing offline draft/reconnect/owner checks still pass. The final Python fixture/partition rerun (including native scroll-to-selected-radio source check) passed all 113 tests, and JS/Python/YAML/diff checks passed.

Exact final adjacent credential AM/PM task review and synthetic quick-tools/keyboard/history journeys passed all three widths as well. Final observed total: 15 browser journeys (6 credential, 9 synthetic), all on the final listed web bundle hashes. An initial parallel final browser launch lost its process session after writing some screenshots; only completed exact sequential rerun logs count toward this total. No native installation or production deployment has been asserted.
