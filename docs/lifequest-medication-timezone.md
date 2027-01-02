# Medication reminder timezone safety — December 23 review
This is a local, private record/reminder, not a dose decision or medical recommendation.

## Behavior
- Each medication schedule now stores its own validated timezone. Legacy v1 schedules are pinned to the verified profile timezone on load, before any later timezone editing is enabled. The migration keeps every existing record and schedule time; subsequent profile zone changes cannot repin a schedule.
- The new reminder form starts with the saved profile zone, allows an explicit timezone, and says that travel does not change the medication schedule. A reminder's local calendar date determines active, future, paused and ended state and the exact recorded slot. Historical entry review uses the original zone.
- A new snooze is available only for an elapsed, unambiguous active slot on that reminder's local day. A notification or correction never silently becomes a different day/time.
- Skipped and repeated daylight-saving clock times are not assigned a guessed instant. The screen lists affected dates and times and asks the user to check the original instructions. The rolling 14-day queue schedules up to 50 slots in chronological order; any additional slots are disclosed. The queue refreshes on app resume and every hour while active. This is not a guarantee of native delivery or indefinite background coverage.
- A failed legacy migration leaves stored bytes and existing device alerts alone, reports an error, and provides retry. No medication details appear in OS notification text and no medication action grants rewards or trust.

## Evidence
- Four new core tests: original schedule/records unchanged across a profile-zone change, distinct local calendar dates and due-only snooze, spring/fall DST gaps, queue overflow count.
- Mocked OS test verifies identical queue IDs/instants after a profile-zone change and cancels an invalid early snooze.
- Signed-in synthetic browser fixture at 360, 390 and 430 px verifies migration, later profile zone change, recording the correct local day, historical review, invalid timezone, the explicit DST gap and isolation from unrelated account data.
- Existing Blue Hour and deferred reminder browser checks are regression coverage. No production records, database migrations, preview deployment, or real dosing instructions involved.

## Open gates
Profile timezone editing is a separate feature. Current legacy schedules are device-local: any older installation must upgrade/pin before another device changes the account timezone. A future Settings flow needs explicit schedule-impact preview, confirmation and cross-device migration safeguards. Physical Android/iOS notification delivery, rolling coverage while the app stays closed, owner acceptance and cross-device medication sync are still not verified. Do not change a user's medication timing automatically.
