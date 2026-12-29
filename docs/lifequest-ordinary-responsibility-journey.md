# X's everyday responsibility conversation

Groups 14, 15 and 39 of the acceptance register; issue #7 items 35,
36, 38, 41, 43 and 61. The mixed responsibility review already supported
typed lists and semicolon-separated clauses. It now also accepts ordinary
sentences and independently authored first-person conjunctions, without
requiring the user to learn a prefix or semicolon syntax.

Example (fictional dates):
- “My practice exam is on 2027-01-08. I need to prepare the Grade 10
  test tomorrow for 25 minutes.”
- Review the exam card separately and choose its date and next step.
- Review the teaching task separately, then save only what you choose.
- With a saved rest window active, “I have 25 minutes free” gives the
  existing choice to rest, see a suitable task, or leave time open. Work
  suggestions respect the existing protected time. No completion,
  reminder, reward or availability window is inferred from the message.
- Ask for the exam's next step or weekly workload. Select the actual
  saved teaching date and open its Agenda timeline.

The existing explicit typed-list grammar is unchanged. Bare conjunctions
inside titles are preserved; a bounded rule-based parser recognizes
independent first-person clauses and refuses a mixed list containing
unknown, timed, recurring, ambiguous or question clauses. A free-time
claim or other unsupported clause in the same list requires clarification,
not silent saving of only the supported pieces. No claim of general
language understanding or paid AI. An omitted task date is the existing
visible, editable profile-day default; an uncertain exam date is not
invented.

## Verification, 29 December 2026

The actual credential loopback browser journey exercises the same user
entry as the app, not an injected fixture card. It confirms independent
review/save, exact task date/minutes and exam date/next step, separate
protected rest, no automatic extra task or reward, and the real weekly
workload date opening the exact Agenda entry. The existing explicit-list,
duplicate, invalid-list, device-only draft, cancellation, reload and
foreign-owner assertions remain. The test uses fictional owner data and
a fixed UTC fixture clock, not Amina's real schedule.

Actual 320/390/430 phone screenshots of the natural mixed review, exam
review, teaching review, protected-rest conversation, workload and
selected-date Agenda inspected at phone size. Existing signed-in mixed
journeys passed twice before sibling integration and all three widths
after integration. The adjacent cross-domain scheduling and workload
journey uses independent real credential sign-ins.

A dedicated installed planning-review phase now also sends the natural
two-sentence exam/teaching message, checks both draft groups, discards
them deliberately, and verifies zero Coins. Installed rerun and physical
owner acceptance remain open. No production data, main, private preview,
other repositories or paid AI were touched.

A later exact regression run reached Chat before its Agenda/card snapshot
finished loading. X refused the typed mixed message safely, but the visible
Quick action could appear ready before the same check. The mixed-plan
entry now shares the exact runtime readiness predicate (active account,
saved-card and Agenda readiness, no pending save/load/error, current
profile day). The genuine credential test waits for the actual enabled
entry before sending the typed conversation, without bypassing the guard
or writing any fictional task during loading.
