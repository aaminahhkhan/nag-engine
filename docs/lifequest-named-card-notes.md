# Ask X for one saved card’s progress notes

30 December 2026 — whole-life planner/chat continuity; acceptance register 20, 23, 39, 41, 61/62 and issue #7 35/41/60–62.

## Reproduced before, actual workflow after

The exact previous review build 108fd76b, signed in using the fictional loopback fixture, had an actual saved Networks exam with a progress note. Sending “Show progress notes for exam QA progress Networks today” yielded the generic “I didn’t quite get that” response. The ordinary across-card recap was separately functional, but still only summarized up to four shortened notes across all cards.

X now recognizes explicit read requests such as:
- “Show progress notes for exam Networks today”
- “What progress did I record for project Portfolio this week?”
- “Show my progress notes for project Portfolio in the last 30 days.”

Find the same entry in Chat → Quick actions → Review notes for a named card. The exact saved card kind/name is verified against the current owner’s complete local card document, including archived and completed records. Same-name cards need deliberate selection; a missing match does not choose a different card. No invented completion, measured time, study outcome, task change, model request, alert or reward. An active draft must be closed or finished first. The new reader is separate from the existing valid general recap.

The focused paper/blue care-styled screen shows exact profile dates, a count, and the complete original authored note text (including backfilled date and actual date of entry). Note date versus Date entered is explicit, including the disjoint yesterday/today result for a late-entered note. It uses five notes per page and five choices per page with full text preserved, not four truncated snippets. The header and fixed Back to Chat action are reachable at 320px. Actual note contents stay out of the normal chat transcript (only generic request/reply receipts); no model or uploads. The existing saved notes and other data remain untouched. Chat stays mounted but inactive/hidden from touch and accessibility while the reader is open. Escape, Android Back and background leave clear this review rather than storing the note preview.

Before opening, changing a note-date basis, choosing a same-name card, or changing page, verify the exact loaded complete document bytes and owner/profile calendar via the existing private card store. Changed peer or damaged bytes refuse and hide the old data. This is a read-only snapshot, not a sync, and no historical claim is inferred. Closing returns to the existing chat; ordinary history remains separate.

## Exact final local verification

- Real credential fixture browser at 320, 390 and 430px: the existing progress-capture/recap journey retained, named exam today with note-date vs entered-date and yesterday empty, full actual save/close and cold data, second owner refusal; 430 also actual named project and keyboard-tab/Escape reduced motion. 390 added fictional pre-existing older and archived duplicate rows, required exact selection; full second page ends with original text, no truncation, change saved bytes after review, page change fails closed and original peer data untouched. Two test-only reload corrections: existing route restores Chat on reload, and a real duplicate card gets the existing " · card 1" accessibility label. No product assertion removed. All three exact final journeys PASS.
- Adjacent real credential chat archive/restore/owner isolation (3 widths) and actual synthetic Quick actions/in-context reviews/keyboard/AI/history navigation (3 widths) pass. Total 9 final browser journeys. Inspected before 390 and final 320/390/430 plus full second page; footer stays visible; 430 tab has visible keyboard focus. No real data.
- 1,420 core tests across 242 files, 37 notification tests, 129 Python fixture/partition tests, both TypeScript checks, JS/Python syntax and diff checks passed. No manifest partition changes. Native actual named-note reader/date-tab/close geometry test added to the existing installed progress-batch path; newly installed Android verification and physical owner acceptance pending.
- Credential exact bundle index-eeb50c19d15a2a4e96c285fca4fa77d2.js SHA256 98557ca117fe0b1c4f9fccc33f6e72ba5862a056c09df50d1ab1daaea289095f. Synthetic index-c319fea769a1bd68023a9100e41000f2.js SHA256 88196dd8c3fb57f07a596194a4f013aa946fe07a0e42091aa2242f94d4780674. Android Hermes index-eafaa4d15a67893942c1a7d70244a608.hbc SHA256 64b5005071cd3a981be606a7827dd6b994eb6823fed9bd53010af5ac9089fba4.
- Previous 108fd76b ledger passed, room integration running, signed-in and Agenda Android queued at check. Prior f63c6ea6 Agenda and ledger passed, signed-in queued; prior rotated drawer edge integration failure remains assigned to separate room lane. No new native result inferred from bundle export. All 62 groups still require appropriate owner/physical acceptance. Main, private preview, production and all other repos untouched.
