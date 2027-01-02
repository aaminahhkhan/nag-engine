# Saved roadmap milestones in the actual planner

## Reproduced before the fix

On the exact preceding review commit `ec690cab`, using the fictional signed-in fixture at 320, 390 and 430 px, I created a teaching project named Grade 10 prep through the ordinary Cards and Chat flows. It contained five chained learning steps: one checked, one undated, one due 24 December 2026, and two due 5 January 2027. These dates were never visible in ordinary Cards → Card calendar → All dates, X's period-specific card calendar, or X's 30-day saved plan. The authored source stayed intact. The separately available complete Roadmap Targets review was not a substitute for ordinary dates.

## What changed

- One verified projection of open, explicitly dated steps feeds Card calendar, X's period calendar, Agenda Timeline, the weekly overview/copy, and the saved-date/month plan. No new parallel roadmap store.
- Calendar scope has Roadmap targets alongside the existing scopes; ordinary All dates includes them. X recognises explicit time periods such as “Show my roadmap targets next month” and “Show my project milestones next 30 days”. The complete, unbounded-by-calendar review remains available.
- Date, source project, prerequisite readiness, estimate, and deadline conflict are distinct. A target is a personal goal, not a timed booking, notification, new Agenda task, or proof of study. No estimate contributes to booked workload, XP, Coins, or Trust.
- The selected date opens the exact existing learning step, and returns to the source calendar/date or X. Read-only views do not write. Completion is possible only through the existing ordinary explicit review. Checked, undated and inactive targets drop out of the calendar, but remain in their ordinary saved paths.
- Exact source bytes, owner, day and valid zone are rechecked before navigation. Ambiguous rows cannot claim an exact step; stale and invalid sources refuse rather than inventing a match. Another owner cannot see the fictional first owner's targets.
- No database schema, network service, Room artwork or live user data changed. No main, production or private-preview publication.

## Exact real-browser and native handoff evidence

The first implementation showed the milestones, but the 430px independent-tab check exposed an open X calendar that kept advertising an outdated target until navigation. The final version rechecks only the currently open verified owner calendar after a same-owner storage change or return to foreground; it removes old rows without silently reloading or writing. At 430px the revised test uses a real second tab's learning-step edit, confirms the old target cannot be opened and the new date appears after an explicit cold reload, then checks separation from another fictional account.

All four exact final credential journeys (320, 360, 390, 430) passed. The 390px journey also inspected the actual expanded weekly target, downloaded an explicitly confirmed selected-date private text copy, and checked the target label, no time reserved, exact project, omission of other-date targets and owner identifier, and unchanged local source bytes. The ordinary step completion updated only the intended saved check, removed that target from both calendars and made the waiting step ready. No reward/task/other private network writes or external requests were observed.

Actual screenshots:
- [Before](evidence/roadmap-calendar/before-card-calendar-390.png) and [after](evidence/roadmap-calendar/after-calendar-390.png).
- Card calendar at [320](evidence/roadmap-calendar/after-calendar-320.png), [360](evidence/roadmap-calendar/after-calendar-360.png), [430](evidence/roadmap-calendar/after-calendar-430.png).
- [Exact waiting step](evidence/roadmap-calendar/exact-waiting-390.png), [month target count](evidence/roadmap-calendar/month-far-360.png), [future selected saved date](evidence/roadmap-calendar/far-date-390.png), [weekly target](evidence/roadmap-calendar/weekly-target-390.png).

Exact final export SHA256, independently generated from this source:
- Signed-in QA web `14394e1b4da7134d64a2b7d14d77e0105751fe927f04b82d212513abfcd1b7be`.
- Synthetic fixture web `c60d4a4728ca11f49fdad8e2cca4862e6b40827482215e5975669f0fc9c9b880`.
- Android Hermes `0d294f55c2de2ae808e469347a77dcadd595318a133b49cc8706b6d9676b8680`.
- Core: 1,659 tests across 280 files, both TypeScript checks, 50 notifications across 4 files, 168 Python checks and manifest 184 (first 183 unchanged). All pass. The existing native learning roadmap journey now exercises ordinary calendar → exact waiting step → return before its original complete roadmap review. Installed execution is still pending, not equivalent to an exported Android bundle.

## Final adjacent regression

On the exact final exports, all 15 original credential journeys passed across 320/390/430: whole roadmap target review, 30-day saved-plan navigation, exact-date optional Cards-only study, future linked vs Cards-only study, and explicit private week/day text copy. All 12 synthetic journeys passed at the same three widths: project calendar/brief, weekly overview, learning path, and Timeline/Study visual interaction. Including the four new credential journeys above: **31 distinct final browser journeys** (19 credential and 12 synthetic). Three exact parent baselines and three intermediate successful runs preceded these; the first 430px stale view failure is documented, not counted as a pass. Readable before/after and selected-date screenshots are committed above. Final source/manifest/JS/Python syntax and whitespace checked. Hosted exact-head gates and physical owner testing remain open; all 62 acceptance groups still require their full release criteria.
