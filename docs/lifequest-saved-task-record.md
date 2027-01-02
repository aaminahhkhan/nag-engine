# Open an exact saved Agenda task from Search and X

Scope: acceptance groups 14, 20–21, 39 and 62; issue #7 items 35, 36, 41 and 60. Extends the existing exact linked-record reader; does not introduce a second task store, screen, or backend RPC.

## Exact predecessor

On b97b70f43347f925de8a0289e7aa3c642574a9d3, fictional credential journeys at 320/390/430 authored two same-title distinct dated one-offs. Ordinary Agenda Finder and X's named lookup selected the correct saved IDs, but only offered a date-wide navigation. [Finder](evidence/saved-task-record/finder-date-only-390.png), [X](evidence/saved-task-record/chat-date-only-390.png). Exact predecessor credential web SHA-256 5ac187ba0b34d6054a7048b5034d7cd2d21e1644fd47ca03fde3ba85afc90f22.

## Behavior

- The selected verified one-off in ordinary Finder and X now offers **Open exact record** alongside the existing explicit date navigation. The transient seed captures exact task/occurrence IDs, owner, calendar and saved status; ordinary records do not depend on a card or pretend to be linked to one. The shared exact canonical reader verifies owner, date, status, archive and metadata before showing the one selected record, not another item with the same name. The existing exact linked-card checks remain in force for actual card sources.
- The exact read-only page shows the saved name/date, clock, estimate, effort, importance and checked/pending/skipped/archive status. It never changes or rewards the task. Original saved status is distinguished from later reported corrections/carry history, which belong in the explicitly separate saved day. Existing routine, promise and reported-status flows remain unchanged. A separate full-day action rechecks the record and navigates to the canonical day; Back returns to the record. Immediate Back restores the same Finder search or selected X result, including its accessible selected state. After visiting full day, Back to Search returns to the ordinary fresh search.
- Same-day/same-name rows resolve distinct real IDs with different metadata; the selected ID is the source of truth. Held read cancellation, account/zone/date changes, wrong-owner results and remote status changes never show stale private contents; reopen or refresh when current. No task/card/model/reward/reminder business writes, no new schema or task data duplication.

## Actual evidence

- [320 Finder exact record](evidence/saved-task-record/finder-pending-320.png), [430 Finder exact record](evidence/saved-task-record/finder-pending-430.png), [390 X exact record](evidence/saved-task-record/x-pending-390.png). Actual fictional credentials, distinct same-name dates, Finder immediate Back retains query and selected row, X immediate Back retains actual selection; explicit full-day and Back. Hit-tested controls and no horizontal overflow.
- [Same date, 10 minutes](evidence/saved-task-record/same-day-10-390.png), [same date, 40 minutes](evidence/saved-task-record/same-day-40-390.png), [archived record](evidence/saved-task-record/archived-390.png), [far date](evidence/saved-task-record/far-390.png), [360 profile midnight refusal](evidence/saved-task-record/midnight-refusal-360.png). Actual separate credential account, foreign or changed status refusal, late read dismissal, no new Cards or task/reward writes. Intermediate v1 exposed a missing accessibility selected-state hook; v2 adds explicit aria-checked and verifies selected return in actual browsers.
- Exact final credential web index-1edb9677ffe009d08e069fe2ce7bfc43.js SHA-256 9acb621a6a097944fdcf4699c51c7f3d7522882291d9f09a2c73f751b70a8953.
- Exact final synthetic web index-16f29375102e20463a89c757bbb52454.js SHA-256 74d92ac42287cd308e1fb1807d8d492fbbfddd268ca0c62b910418f30735835e.
- Exact final Android export index-16011176e6c23148a93cdf50bf3bb7ee.hbc SHA-256 41eb80e083532741f86d80ffd25c2b45d989eba1559670128a88ab10051777b4.
- **33 distinct final phone-browser journeys passed**: 21 actual fictional credential journeys (4 new exact record at 320/360/390/430, 3 ordinary Agenda Finder, 3 named task lifecycle, 4 linked card status/read including rollover, 1 named Agenda link, 3 later promise picker, 3 dated past-task correction); 12 synthetic signed-in (3 each ProjectBrief, ChatQuickTools, LaterAgenda, PreviousDayRecovery). Three exact predecessor baselines. Ten actual phone screenshots (2 predecessor, 8 exact final).
- Core 1,677 tests / 284 files, notifications 50 / 4, Python 171, both TypeScript, all 3 exact exports, JS/Python syntax, append-only credential manifest 191 groups (first 190 unchanged), plan and whitespace validation passed. Native exact archived X and Finder open/back authored in the installed phase; Android export alone is not installed-device evidence.

All 62 release gates remain open; local checks do not establish hosted CI, installed native, physical-owner/deployed/auth or owner visual acceptance. No main, private preview, production data, schema, Room source or other repository changes.
