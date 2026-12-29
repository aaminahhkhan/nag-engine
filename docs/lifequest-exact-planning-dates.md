# Exact-day requests for X's planner

Previously availability and mixed whole-day requests accepted today/tomorrow only, even after the user had authored a saved task/study block for a specific calendar date. A long native learning journey at ece0750 crossed UTC midnight: it authored a dated task and later reinterpreted "tomorrow", so the actual 30 Dec review counted the wrong day's untimed task. The existing exact-date study parser and seven-day Agenda controls already made an explicit date a natural extension.

## Behavior

- X accepts exact ISO dates, clear named dates and unambiguous weekdays for saved availability, time-overlap checks, and the combined task/study day editor within the existing seven-day planner. Relative today and tomorrow keep their existing meaning; invalid, past, ambiguous, or beyond-window dates ask for a new date. Nothing is claimed about free time without verified saved data.
- All one-day chat-to-planner handoffs capture owner, actual profile day, zone and exact selected day, including bare requests without hours. No auto-save. Missing hours remain blank; multi-day study/task flows retain their existing exact seeds.
- Genuine profile rollover invalidates the old clocks and review. The fixed amber warning presents an explicit current-date confirmation; changing just the hours cannot clear it. Previous/next/day selection is an explicit new confirmation. Review and read-only overlap/open-time RPCs stay disabled until a date is explicitly reselected. Old schedules, tasks, study and rewards remain unchanged.

## Verified

Credential export index-eb7935a87c93fe7800b1687a5429441b.js SHA256 62e849da82426c59fabf4314029da3f34cf95a4fd42bc0b40fbf0b62edacf629. Three genuine credential 320/390/430 journeys check named date at horizon, past/outside refusal, ISO tomorrow, matched frozen device/server rollover, stale hours cleared, typing alone cannot trigger any snapshot, explicit reselect (keyboard Enter at 430), verified exact 145-minute opening with 5-minute rest, then same exact-date mixed plan, no cloud mutations. Three adjacent credential overlap/three mixed-day journeys retain original behavior. Synthetic export index-991b86ebddccffffa6be630ae568d6cf.js SHA256 f85ff2493d293ff0ed5de5239c5cfd9be0ac9b877001b01176e2ce8ebaf48c2a: three existing multi-day window/peer/retry journeys including stale midnight PASS. Actual before/after focused screenshots inspected. Core 1,253/211 files, 34 notifications, 107 fixture/native/partition/scroll, both TS, syntax/diff pass.

## Related native QA repairs with exact time evidence

- Learning: native run captures first actually authored study date, asserts genuine relative Tomorrow, derives the second date, and uses explicit saved calendar dates for subsequent availability/mixed/multi-day study. No task/study/user result assertion removed. Browser exact date scenarios verify the new functionality, native rerun pending.
- Care: native water record retains the exact saved day. When a later genuine new day starts, new Help Today must be empty before explicitly selecting the old date. Three independent real credential 320/390/430 browser rollover tests confirmed 250 mL on original date, new Help Today empty, original date selected through date chooser, and unchanged private bytes/no writes. Native test updated accordingly. No care behavior changed.
- Account: a repaired 18-minute task at 23:54 cannot fit within the remaining day and original five-minute start buffer. The native test now checks the explicit unscheduled state only when there is mathematically insufficient time, otherwise keeps the original 'Suggestion' assertion; cold readback of exact 18-minute duration remains. A deterministic new core test confirms no suggestion and unchanged usable estimate at 23:54. Native rerun still required.

Total 15 browser journeys (3 exact-date, 6 adjacent credential, 3 synthetic multi-date, 3 actual care rollover), actual screenshots inspected. All 62 physical and owner acceptance groups remain open. No main/private preview/production change.
