# Future Saved plan: recurring starts and actual exceptions

Acceptance groups 8, 9, 14, 15/62 (routine schedules, date-bound planning, timeline, quality).

## Behavior
- On the exact selected day (7–365 days ahead), the ordinary Saved plan route from X or Later tasks now also shows a distinct **Routine plans** section. It was previously explicitly excluded. Routines use the saved start date and selected ISO weekdays. They remain read-only plans, not pending occurrences or completed actions.
- A real existing occurrence on that date takes precedence, including its own moved clock, status and identity. Inactive definitions and absent dates are not projected. Legacy definitions without verified start or weekdays are counted as needing review; no date is invented. Gaps or repeated local times produce no guessed alarm. The section explicitly does not cover overnight routine continuations, prayer windows or private reminders.
- Exact owner, profile date and timezone checks precede and follow read. Stable ordered 20-row pages have a fingerprint of the selected candidate snapshot; changing the source before another page invalidates the whole list and requires reload. Separate empty, loading, failure and unresolved states; no task materialization, reward, alarm or server mutation.
- Compact blue repeating-plan rows, sage saved entries/exceptions, gold unavailable clocks, four initial rows and explicit more. Visible timed starts precede unscheduled/unknown clocks within the displayed slice. Task-only and 30-day range remain unchanged. When only the one-off list is empty, the full Saved plan says “No one-off tasks,” not “A clear page.”

## Evidence
- Baseline 4ca5f92 actual 390px selected-date Saved plan omitted routine plans.
- Actual isolated PostgreSQL/PGlite full migration smoke: 24 exact matching definitions, 20+4 pages, moved saved clock/status, wrong weekday and future start, stopped/legacy/foreign rows excluded, stale page rejected, spring/fall ambiguity, no occurrence/wallet writes.
- Actual phone-sized browser fixture exercises exact date, plan vs actual exception, held owner/account/date isolation, 23 rows next-page invalidation and reload, timed ordering, unknown clocks, Tasks only, different day, selected task creation/cancel and unchanged read-only data.
- Real fictional credential path checks actual saved future routine through X before and after the reviewed stop, restart and unrelated account, unchanged wallet.
- Installed Android signed-in tests now visit the edited future routine and the fresh-account empty state. Native result and owner/physical-device approval remain open. No production data or migration/deployment performed.
