# X: 30-day study and deadline calendar

Before this change, X could show a named card, one exact saved date, and the
whole-life next seven dates, but had no explicit dated month-range overview
for exam preparation and project deadlines.

New read-only questions include “Show my study and deadlines over the next
30 days”, “What project deadlines do I have next month?”, and “Show my study
this month”. Next 30 days is today plus 29 profile dates, this month is the
remaining calendar dates, and next month is the next complete calendar
month. Separate deadline/study scopes and exam/project deadline filters are
preserved. No guessing of ambiguous dates, free time, completion, time or
workload. An explicit date-only deadline has no inferred clock; planned study
shows its saved timing or needs-review/no-clock status. Only active cards'
matching dates are displayed. Undated or invalid-deadline cards are counted
separately, not silently scheduled.

The focused Blue Hour calendar has a date span, gold deadline count, blue
study count and sage checked-session rows. It groups chronologically by day,
shows four dates and four items per date initially, with explicit paging.
Unchecked minutes count only the planned minutes of unchecked saved
sessions, not time worked. Each result opens the exact stable card ID,
including same-title cards. The existing card-byte, owner/day/zone,
active-context, serial and snapshot safeguards revalidate before opening.
No writes, reward, reminders, cloud provider, or local model call.

## Evidence

- Both typechecks, 928 core tests / 168 files, 28 notifications, 73 Python
  tests, syntax/diff checks PASS.
- Exact combined branch parent 38169a8 (room-only sibling window replay
  fix), synthetic export index-30d85367aeac6c663a8f4025689be458.js SHA-256
  2baaa39c838366d0f4fce9702185514465e1d22922bba007f7eb00d165e6a600:
  nine actual 320/390/430 browser journeys (project brief, weekly overview,
  reviewed project deadline). New 30-day and calendar-month range checks
  show exact counts and date ordering, paged dates, same-name exact card,
  filters, stale peer refusal, empty other-owner and no business writes.
- Exact credential loopback export index-783912ff1ea5edb04083d02e89a26bac.js
  SHA-256 3c0d8e4590f74516d563ae5820c234bf30d0a4c38a46c90a9da112c667d63b9a:
  three full 320/390/430 exam study-owner journeys PASS, including real
  created exam and chapter study blocks, checked/unchecked semantics,
  new overview and exact card opening without mutating persisted card.
  Actual 390px screenshots inspected; installed native calendar read authored,
  hosted and physical-owner results pending.
- Prior 5dd3426 integration run 51978913268 passed all eight shards and
  the 132-test aggregate; web and reward ledger passed. Native run
  51978913284 failed before compilation on missing NDK 28.2.13676358 during
  SDK manifest network-unreachable error; rerun failed jobs requested and
  Android build currently running. Prior exact 47514d2 signed-in Android
  all five native phases and aggregate succeeded. No waiver or change to
  native assertions. Main/private preview/production untouched.
