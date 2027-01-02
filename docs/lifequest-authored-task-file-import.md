# Reviewed task lists from a selected local file

Issue #7 items 35, 36, 37, 38, 42, 57, 60 and 61; acceptance register groups 7, 13, 15, 39, 43 and 62. This adds a real explicit file-to-Agenda path, separate from evidence notes and project/exam recall imports.

## Owner workflow

Open **Chat with X → Quick actions → Tasks → Import a task list** (or search for "import task list"). Choose one authored .txt or .md file. For example:

```text
Add tasks:
Draft student worksheet tomorrow for 25 minutes | important | effort: 4
Review network notes on Friday for an hour
Organize notes
```

Review the file summary, then use the existing task review to edit titles, dates, estimates, importance, effort and select exactly the rows to add. An omitted date defaults to the visible current profile day; there is no automatically invented duration, scheduled clock, recurrence, reminder, completion or reward. Discard/close changes no Agenda entry. An unrelated unsent X message is preserved. Closing/switching accounts loses the ephemeral file candidate, not saved work.

## Implementation and safeguards

- Reuse the existing bounded strict UTF-8 text decoder, native DocumentsUI picker and authored task grammar. Maximum 16 KiB before reading, explicit Add tasks header, 1–8 rows, 2,400-character task-list parser bound. Reject invalid/ambiguous/timed/recurring/checked Markdown rows, invalid dates, malformed lists, duplicates within the same file/date and unsupported file types as a whole. No silently dropped rows. Date control uses profile calendar and exact current day through 365 days ahead.
- The generic `AuthoredTextFilePicker` is shared with the existing recall-file workflow; explicit picker request token, live state, scope, disabled state and native cancellation guard. A late file result cannot enter a different account/date/zone. The task-file screen uses an additional readiness and active-review guard, accepts once, and enters the existing reviewed canonical task batch with its exact scope, selected-row advice/validation, durable request/retry ID and server owner/revision checks. Actual save only on deliberate review; repeat/lost-response handling is the existing batch receipt, not a new reward system. Deliberate later independent imports are still new reviews, not automatic synchronization.
- Raw file bytes and filename are ephemeral. No whole-file upload, AI call, message containing the file, retained handle or raw text entered into history. Only the selected confirmed task descriptors are sent through the existing canonical task creation path. Existing ordinary unsent chat is neither replaced nor sent. Actual owner-scope/calendar change blocks save; an owner switch during file preview discards it.
- Visual: at 320px the initial verbose preview put the action below the fold. Final selected-file review removes the example/instructions and unrelated empty-thread starter cards, showing one prominent review action, discard and close, with the composer disabled for sending during file selection. Actual three-width screenshots confirm the complete primary button in the first viewport, source and count readable, semantic colors inherited through the existing palette and authentic night skyline retained. The row editor and Agenda use existing design.
- This is explicit local file selection, not a live desktop connection, arbitrary worksheet/PDF inference, background scan or automatic import; true owner-device pairing and physical acceptance remain open.

## Verification

Final exact fictional credential web bundle SHA-256 `7e95523e5e11f426b1cec82c91c0872f8d861472a1f8bdefc0a0359c990b3332`; synthetic web bundle SHA-256 `5ca1c79c94782b578b3b497a2a396992fee5c5468fb16ee0ea016a1cf6095483`.

- Actual 320/390/430 credential task-file journey: rejects unsupported before reading and ambiguous list without partial write, discards selected file without changing existing unsent chat or Agenda, shows primary action within the actual viewport, enters the actual editable task row review, checks original dates/effort/estimate, edits second estimate, deselects third, saves precisely two tasks with a single canonical request and exact owner, retains both in Coming up after cold reload; excludes unselected text/filename/raw file from saved chat/local retry store and requests. At 430 additionally signs out during a live file preview, signs in as a different owner (no file/draft), returns to original owner with the earlier unsent draft restored but no imported file, then explicitly selects again; verifies independent account cannot see the committed tasks.
- Existing actual recall import and dated task batches at 320/390/430, plus synthetic X Quick actions, typed task batch and recall batch at the same three widths, verified the shared picker and ordinary flows on the exact final exports. All 18 final width-specific journeys passed (nine genuine credential, nine synthetic). Native real DocumentsUI task-file scenario added inside existing multi-date batch test; installed result pending.
- Core: 1,357 tests / 228 files, notifications 37 / 3 files, Python fixture/partition 116. Both TS checks, JS/Python/YAML syntax and diff whitespace pass. Android Hermes export passed, SHA-256 `1b1b788bea0a28d09ad01426fde0d532111a65262bcc1e7a9e43970fbdf060ff`, separately from installed evidence.
- Previous exact `b16f883` hosted integration 52569841515 passed core/offline, eight signed-in shards and aggregate. `df8b076` hosted integration52566335543 and Agenda Android52566335563 all four phases/aggregate passed. This does not close account recovery real email setup, this new native workflow or all 62 owner/physical gates. No main, production or private preview update.
