# Time-based task promise: finish by a reviewed local clock

Promises → Tasks → Finish by a time selects the actual Agenda task or weekly routine and a 24-hour deadline in the current LifeQuest profile time zone. Review names the task and clock before any save. A changed one-off target or already-passed/unresolvable one-off deadline is refused. It follows the task ID, not a same-name task, and uses the same task check lane as all/count/selected rules to avoid multiplying Trust.

At the end of the original profile day the canonical completion must be at or before a uniquely resolved wall-clock instant and after the promise was created. An undone mark cannot satisfy it; a late completion does not satisfy the deadline. Missing evidence, a cutoff before creation, a nonexistent/repeated DST clock, or a changed profile timezone produces no result. A changed zone is visible on the active card; the user can end and explicitly review a new deadline. One-offs end after an actual result, routines continue for their saved occurrences.

## Verification

- Both typechecks and 591 core tests passed.
- Full isolated migration SQL: exact target/clock/zone, past one-off refusal, real late/early completion, first day, DST spring-forward gap and timezone change no false results; existing selected task, prayer, vow and 33-table owner deletion regression.
- Signed-in synthetic browser 320/390/430: task and clock selection, invalid 24:00, stale/unavailable deadline response, exact review/save/reload, active timezone-pause indicator and earlier selected task/prayer flows. Narrow review inspected.
- Hosted exact-head checks and physical owner acceptance pending. This is the time-based task deadline variant, not a claim that all possible discretionary time/proof contracts are complete.
