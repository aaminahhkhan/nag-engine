# X: natural exact future-date reads

Previously, "What do I have on January 29, 2027?" was refused outside the
seven-day overview, even though "Show my saved plan on January 29, 2027"
could already open the same exact date. Numeric relative offsets and common
written numbers were not parsed.

Explicit read-only questions now open the same exact Saved Plan across days
7–365: tasks, routine plans/exceptions, study, deadlines and protected windows.
Task-only phrasing retains the task-only view. The close horizon retains the
seven-day recap; past dates retain their existing history route. Relative days
and weeks use the saved profile date, not device-local elapsed hours. Examples:
"What do I have in two weeks?", "Show my schedule in 14 days", and
"What do I have the day after tomorrow?". Invalid ranges, vague dates and
ambiguous months ask for clarification; distant planning advice remains
separate from saved facts. The read refuses stale profile-day context, offline
or unavailable Agenda, and an open review. Existing owner/calendar-bound
navigation and read validation are reused. The prayer provider is never
called automatically and private reminder times remain hidden until explicitly
revealed. No tasks, rewards, reminders or calendar entries are changed.

## Evidence

- TypeScript (core and mobile), 923 core tests / 168 files, 28 notifications,
  73 Python tests (including integration-shard contracts), syntax and diff check
  passed.
- Exact synthetic export index-8fa09a5b38e6c53a8e41e8562c6d8ed0.js SHA-256
  b7fa381962e41eedebaa3b03118abf33e0435159fb74d90303f910871ed87c18.
  Six actual browser journeys: weekly and Later Agenda at 320/390/430.
  Ambiguous interval/366-day refusal, ordinary named-date and spoken seven-day
  question open the exact full plan, no auto provider or disclosure, earlier
  routines, stale calendar, account isolation, and no task mutations verified.
- Actual credential-based fictional owner journey at 390px:
  index-51238ad45735ff5332f88a997b3869d3.js SHA-256
  7521b942c656ed95c5b7de3e2363ba9d71eb38e8e995d9466055591b4f097bbc.
  "What do I have in 23 days?" opened Jan 15 using Dec 23 profile date;
  real saved tuition window, private reminder and explicit prayer preview,
  account isolation and complete owner-day journey passed. First local
  invocation omitted the fixture clock before starting the server and was
  refused at signup; matched both server and browser fixture clocks and reran
  the entire journey successfully. Installed Android test now asks a natural
  exact-date question; hosted verification pending.

## Previous full integration gate

PR run 51967942707 on head dd1ea34 passed core/offline, build, all eight
signed-in shards and required aggregate job 160681276025. Its exact PR merge
checkout 41173a09061062bd8e8682c24ee9e43869f5e010 and archive SHA-256
37a4514f84d0ef3e95f9cec2cdf223d1b3762199c406be319eeb8a3cc593ac14
verified all 131 exact PASS receipts in the aggregate job log. This resolves
the previous integration timeout, not a whole-app release declaration.
Main, private preview, physical-device/owner acceptance unchanged.
