# X opens the exact routine-stop review

31 December 2026 · Issue #7 items 35–38, 61–62 · feature register groups 7–11, 39, 62 · review branch only.

## Reproduction

The actual preceding signed-in QA build (parent `c2ac533b`, web SHA-256 `187fc4b13f70fdb82e52d839e3f945755df06ed5d617c29f323b0a5be1ffce92`) let the fictional credential owner Agenda Birch author **Cedar weekend review**, a 15-minute daily untimed routine. After saving, the direct chat request `Stop routine: Cedar weekend review` returned a generic fallback. The ordinary Agenda stop/Keep routine review existed and could identify the actual source. [Reproduced on the preceding 390px export](evidence/chat-routine-stop/baseline-390.png).

## Implementation

- Exact explicit `Stop routine: name` / `End my routine: name` and a Tasks quick action now open the ordinary reviewed Agenda action rather than creating another write path. Vague or conditional requests, malformed quotes, absent names and bulk instructions cannot select a series.
- X verifies a fresh active source against the current owner, calendar and local source revision. If there are same-title routines, X displays days, clock, duration, start, effort and importance; indistinguishable displayed choices refuse instead of asking the user to guess opaque IDs.
- A one-use in-memory, owner/day/zone/source-bound seed opens the exact Agenda review. A stale or foreign read cannot bind another routine by name. Keeping the routine or leaving the review does not stop it. A generic chat yes is not confirmation. The real Agenda review alone can deliberately stop the selected series.
- The existing canonical RPC, receipt, exact retry and history rules remain authoritative: remove unfinished open occurrences (including today if pending), retain completed and closed history and unchanged XP/Coins. X reports a factual stopped receipt only after the actual reviewed stop succeeds; it does not promise a result before confirmation. In-app nags are suspended during the handoff/review.
- No schema, production data, notification scheduling or optional model changes. The loopback QA fixture has a separate opt-in for actual newly authored routine sources; default fixture restrictions remain intact.

## Verified actual phone-sized interactions

The exact final genuine credential web export authored the same named routine then verified ordinary cancellation, deliberately completed today's occurrence, authored a second same-name routine with different displayed details, selected the correct source and confirmed only after the existing Agenda review. The remaining routine and unchanged wallet were independently read back after reload. The 390px journey also verifies a deliberately foreign read is refused, and a lost committed response is retried using exactly the same stop payload/request ID without a second stop. At 430px, the simulated calendar advances one day and real sign-in returns yesterday's completed archived occurrence; the second fictional owner cannot select the first owner's series. No unasked task/reward mutations, external calls or page errors.

[320px actual named stop review](evidence/chat-routine-stop/single-review-320.png) · [390px real duplicate choice](evidence/chat-routine-stop/duplicate-choice-390.png) · [430px selected source and consequence](evidence/chat-routine-stop/selected-review-430.png) · [390px X factual receipt](evidence/chat-routine-stop/chat-receipt-390.png) · [430px completed archived history](evidence/chat-routine-stop/retained-history-430.png). Actual render inspection, not mockups. Existing paper surfaces, clear destructive/keep actions and readable source metadata retained.

## Validation

- New genuine journey passed at 320, 390, 430 CSS px. Existing ordinary genuine reviewed routine-stop and named-task lifecycle regression at 390px both passed. Existing synthetic routine-edit flow passed at 320/390/430. Existing synthetic Agenda window/move flow also passed at 320/390/430. Total **11 distinct final browser journeys** (five genuine, six synthetic). Both exact web exports and the exact Android export succeeded.
- Full core suite: 1,550 tests / 265 files. Notification suite: 41 tests / 3 files. Python fixture and runner suite: 165 tests. Both exact TypeScript checks, JS/Python syntax, manifest plan, diff checks passed.
- Disposable PostgreSQL/PGlite full migration regression passed: exact current owner/revision/calendar, settled and closed history, peer change, exact retry, wrong owner, zero wallet change. No production migration.
- Credential manifest adds group 141 only; previous 140 groups structurally unchanged. Prior SHA-256 `6a9fa2f93b29384e34af822b5bc5869a5a4a563d411d2731358bce710cc582fb`, final `2aaefc95c39c0625c22679566133fa48fbe666ae210d05533854172af2540929`.
- Exact signed-in QA web SHA-256 `835f25a4001de9f4d1f60c47a45bcc08827ba5b4e34cbb7492104d06e2d21446`; synthetic web `53d168ed8548725c1d089a781a2c0ceeb95eefc3995cc0d1b6b51257d644dde9`; isolated signed-in Android Hermes `19f3cc0ab7df1da0227d1ff5c6183249c2a030f85423210acefa2858ba4dc1ce`. The first local Android Metro attempt was interrupted after a long quiet interval; the unchanged-input retry exited successfully. Export is not an installed APK.
- Installed Android planning-review test keeps the ordinary Agenda cancellation and then opens the actual typed X stop request, confirms through the same review, and preserves existing cold readback/wallet assertions. Installed execution, physical-owner acceptance and deployed real backend remain pending. All 62 complete release gates remain open. No main, private preview, production or other repository change.
