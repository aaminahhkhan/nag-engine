# One realistic free-time activity

Review candidate only; this does not certify all LifeQuest requirements or publish the private preview.

## What changed

Both X Chat (explicit availability or “What can I do in 25 minutes?”) and Agenda → Plan or rest now use the same task-or-study recommendation. Previously the quick gap could claim that no task fit even when a saved, untimed exam study block was available. X now checks the actual current profile day, known fixed tasks, timed study, private reminder and protected-time reservations, and the user's rest choice. The two-minute spare-time buffer remains. An explicitly important fitting task wins; a fitting linked study block for an exam within three days may take precedence over ordinary work. Otherwise study is a fallback when no task with a known fitting duration exists. Only one activity is offered. Future, missed, completed, unlinked, timed, closed and expired study blocks are never substituted into the gap. Uncertain study clocks and fixed commitments prevent an unsafe recommendation.

A blue study result with one berry action and clearly distinct rest/change controls replaces the scattered availability controls while that Agenda suggestion is open. The actual saved study row opens by its card and study IDs. X Chat opens an exact, unstarted focus preview only after the current owner/day/zone, available window, card, private reminder and protected-time snapshot are rechecked; the user still decides whether to start. The recommendation creates no appointment, changes no task, marks no study, sets no reminder, and awards no XP or Coins. Not now and Rest remain legitimate outcomes. The existing daily travel/rest review and multi-date schedule reviews are unchanged by this specific quick-gap slice.

## Verification

- Five new core cases cover urgency/importance, exact fallback, rest and buffers, fixed and uncertain commitments, profile midnight, and excluded study states.
- Browser tests use a fresh fictional signed-in loopback session with two authored study blocks, an existing ordinary five-minute task, explicit choice/rest, focus preview and exact Agenda view, a subsequently authored protected class, reload and a deliberately changed saved card to verify stale selection refusal. No new production data, test modes, timers or reward operations are required.
- Real installed Android and physical-owner acceptance for this new path remain pending. Existing native test results are reported separately.

## Exact reviewed build evidence (27 December 2026)

- Actual signed-in browser build `index-2f4c94beffee8e9900cf5dfb2000868e.js`, SHA-256 `f126690bcabd4d0381416766fc3c07f6027c70852f119c2a6684349bdcfb0910`: 320/390/430px all passed the new genuine-credential journey. The 430px device uses UTC while the narrower devices use Karachi, with the same saved profile clock. The class was actually authored at 11:15 in the UTC profile, not inferred from the local device clock. No business/reward/notification scheduling writes arose from either recommendation. The 430px check intentionally changes the local card through an isolated QA peer-write simulation before tapping the offer; it refuses the stale focus handoff and leaves the peer's record unchanged.
- Signed-in synthetic build `index-1431e4bd2088a37fe007836ef3cf376f.js`, SHA-256 `ad56771a3b74b8618fcd4db3aebebfbadbfcb5b63ae4607476a3899998e7b38b`: 12 actual browser journeys across three phone widths (natural availability, rest follow-up, ambiguous study clock, protected time) passed.
- Separate offline fixture build `index-03aa7edf77bf5e10b985040c3aeba937.js`, SHA-256 `b148702e6f52010b4bd36cf0a9efde20d1a92a0b170a60f7775bacc3afde1fda`: four Agenda visual/function journeys at 320/360/390/430px passed, including the original rest review and saved-card round trip. The test-mode-off build cannot open offline URL fixtures; re-exported in the intended test mode rather than loosening its checks.
- Inspected the actual 320/390/430px result and exact unstarted focus screenshots. The focused result hides extra planner buttons until “Change window”, keeps the bottom dock usable, and differentiates safe rest, editing and the primary action.
- A standalone installed learning scenario now exercises X and Agenda entry to the newly authored one-minute study block before retaining its pre-existing real timer/credit/restart test. It still needs hosted emulator verification; no invented native success.

