# X: reviewed personal study reports

Acceptance crosswalk #7 items 35, 40, 41 and 44 (register planning and study groups). This is an incremental feature, not release acceptance.

## User journey

In Chat with X, type an explicit report, such as:

- `I studied 35 minutes for exam: Networks yesterday — paper notes`
- `Log study time: 20 minutes for project Portfolio today - Read documentation`
- `I revised for 25 minutes for exam "Database: SQL" on 2026-12-20 - Practice questions`

Alternatively, Quick actions → Study → Log study outside the planner inserts an editable example/prefix, not a write.

The previous exact 06d8a11 credential build responded that it did not understand the report and echoed the raw statement in chat with history enabled. The current reserved intent checks exactly one saved active examination or project (explicit kind and exact name; duplicate names require selecting one). It opens the existing Records study editor with the authored date, whole minutes and note. The user reviews and may edit all three. Card kind is explicit even when an exam and a project share a title. Sage minutes, gold date and a wide berry Save study log button give the form one obvious primary action. Cancel does not save. The recorded day is the real current profile day; yesterday is derived from that calendar, not the device zone.

Only 1–1440 whole minutes, today/earlier ISO date or yesterday, and a 1–400 character note are accepted. Missing, future, fractional, unclear or unsupported phrasing requests clarification; no guessed card or hours. A second identical note on the same date requires reviewing existing records, not minting another entry. Already open planning reviews are preserved. The exact card ID/bytes, owner, profile day and timezone must still match at navigation and save; stale peer writes are refused. Archived and completed cards are not chosen by this conversational entry point. The ordinary Records editor's existing manual report, correction and removal remain available where eligible.

The report is an estimate stored on the existing local card as `reportedStudyMinutes`. No tasks, study checkmarks, timer records, chapter credits, alarms, XP, Coins, Trust, model requests or server writes are created. Checked and measured minutes are never summed with an estimate. Reserved draft text is removed from persistent chat draft history, and submitted messages retain only a generic review marker; raw note/card details are not sent to an optional model. The selected private record is still included in the normal explicitly requested device-plan export.

## Verification

- Baseline: actual credential 390px exact prior build, authored exam/project, send explicit report, no editor and unchanged card bytes (baseline screenshot inspected).
- Core parser/seed regression tests, original plain note path and ordinary manual study path retained.
- Final exact combined source includes sibling 240b432c companion greeting, not a parallel branch; test verification and exact bundle hashes recorded in the continuation ledger.
- Installed Android learning phase now includes real typed report, actual ordinary review/save, separate cumulative estimates beside real one-minute check and timer, and unchanged wallet. Hosted installed verification of this new slice is pending; device-local persistence, real owner/physical-device acceptance and full release are separate gates.
