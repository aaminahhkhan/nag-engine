# Profile time-zone review (review branch)

Settings now opens a read-only impact review before any calendar clock change. It compares the saved profile zone and proposed zone at one server instant, rather than silently using the device clock.

- Timed one-offs retain the absolute appointment instant; the displayed clock/day can change. Date-only items retain their saved date.
- Upcoming routine, study and protected-time slots retain their intended wall time, so their actual instant can change. The 14-day lookahead identifies missing/repeated DST times and elapsed/active windows that need review.
- Settled task/prayer history and earned rewards are not rewritten. Saved prayer location/times require their own review. Medication plans keep their original pinned timezone, and the screen shows only plan counts by zone, not medication details.
- The owner-scoped read-only RPC includes pending one-offs beyond the normal Agenda horizon, exact snapshot revision, and explicit incomplete result when more than 500 one-offs or routines exist. Invalid response, incomplete or unavailable local data, and service failures remain visible; the user may retry.
- No clock, calendar, prayer, reward, or OS alarm write occurs. The current review is deliberately not an Apply button.

## Evidence
Isolated PostgreSQL smoke verifies owner isolation, future task coverage, history unchanged, deterministic revision, invalid zone rejection, 501-item cap and anonymous denial. Core tests cover decoding and impact semantics. Synthetic signed-in Chromium at 360, 390 and 430 px checks the settings path, old/new displays, local commitments, DST, retry and no writes.

## Remaining
Atomic application must serialize against calendar writes, confirm an unchanged review, preserve historical day/reward identities, migrate future schedules without ambiguous clocks, handle prayer location separately, reconcile device alarms and legacy medication clocks and account for older clients. Physical-device and real signed-in acceptance remain open. Do not label the timezone-change requirement complete until these are verified.
