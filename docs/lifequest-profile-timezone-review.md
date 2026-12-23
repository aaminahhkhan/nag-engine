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

### Calendar mutation hardening
The review branch now prevents ordinary clients from deleting/recreating the profile or directly changing the profile timezone after onboarding, and disallows resetting completed onboarding as a bypass (when database developer mode is disabled). A genuinely new account may choose a valid timezone during initial setup; a legacy account with existing calendar/reward history must keep its saved clock during setup. Ordinary name/settings edits and repeated setup requests with unchanged time zone still work. Untrusted direct task insertion/deletion, occurrence insertion and task schedule-field changes are denied; existing canonical create/move/archive RPCs and permitted metadata updates remain available. The existing developer-only fixture flag must explicitly be disabled before release: it is intentionally enabled in older development migrations. This hardening is not the eventual atomic clock-change transaction.

### Reward accounting
Completed task effort is saved separately from mutable task metadata. Legacy completed rows freeze their available effort at migration time (the original historical effort is not recoverable); earned XP/coins are unchanged. Canonical complete/undo and automated toggle-lock reversal now acquire the existing owner occurrence lock before inspecting reward counts or rows. Simultaneously completing two small tasks must not both receive the last full-reward slot. SQL smoke covers migration preservation, edits to completed task effort, retry, undo, account isolation and all existing local smoke tests; a new full-migration multi-connection PostgreSQL CI test checks the real race. A broader abuse/balance policy for intentionally mislabeled tasks is separate from this correctness fix.

### Missing or repeated local clocks
Canonical timed one-off creation rejects missing/repeated clocks; moving a task also refuses both cases. Routine occurrences on those dates remain present and completable, but no unverified alarm is created. A move into a date with an unresolved fixed routine is refused rather than pretending that time is free. Existing future pending invented alarm instants are cleared while preserving the task/date and all completed history. Home, Agenda, Timeline and task-list chat show “time needs review / no alarm” rather than claiming an exact time. On the next normal refresh, reminder reconciliation removes obsolete scheduled alarms; native-device alarm cancellation after this migration still needs verification. Editing a recurring series' clock or resolving one affected occurrence in place remains a follow-up (do not silently change its recurrence).

Verified on full isolated PostgreSQL migrations with New York missing/repeated hours and Lord Howe's 30-minute change, preserving valid future alarms; all 16 SQL smoke tests, 473 core tests, both typechecks, Expo export and signed-in synthetic browser at 360/390/430px through Home, Agenda and Timeline. Prior exact reward CI 51334375723 passed both the existing wallet race and new full-migration concurrent task completion test.
