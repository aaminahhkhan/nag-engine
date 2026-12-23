# X morning check-in and evening wrap-up

Amina wanted X to understand her whole day without pushing more work into every gap. These are real rule-based check-ins alongside the existing travel/rest and study catch-up flows.

- Enter Chat with X and choose Morning check-in or Evening review, or type "Start my day", "Wrap up my day" or "Daily review history". Ordinary greetings remain conversational.
- The review reads the profile date, actual tasks done/pending/skipped, study minutes credited today, today's outstanding study sessions, and the nearest real exam/project date. It never treats a different day's task as today's or counts an unfinished session as complete.
- Choose energy (optional), a focus from actual pending tasks/study, or leave the focus open. Add an optional private note. Saving is explicit and stores a **snapshot**, not a new Agenda event. Timed tasks display in the profile timezone. X says nothing is moved/marked; no rewards, reminders, local AI calls or task changes are triggered.
- Saved history lives in the account-specific local key. One morning/evening record per date; a same-day update replaces that review only, not the other stage or prior dates. History opens in pages, with two-step removal, stale-copy protection, and no automatic deletion of older entries. If the profile day changes while a review is open, saving the stale snapshot is blocked until a new review opens. Unreadable storage is preserved rather than silently reset.
- Notes are local to that device; no model or cloud memory upload is involved. Cross-device history sync and account-deletion cleanup remain separate gates.

## Test evidence
Core checks validate intent, real date-filtered snapshot, study credit date, history replacement and damaged/duplicate storage rejection. Real Chromium synthetic account tests at 320, 390 and 430px covered morning counts (1 done, 1 pending, 1 skipped, 20 study minutes done and 30 pending), energy, focus, note, no premature writes, evening, persistent history, confirmed removal and distinct account keys. At 430px the device uses UTC with a Karachi profile; advancing over profile midnight blocks an open review's save. Inspected the rendered narrow phone screenshot (gold count tiles, readable labels, no horizontal overflow). No real user data, production deployment, paid AI or other repo involved.
