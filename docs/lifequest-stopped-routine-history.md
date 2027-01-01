# Stopped routines: separate saved history

Review scope: LifeQuest-only integrated review, predecessor `efb5cec8547aa9dcfea09bad77bcf6b2c6db8f36`. This is a read-only improvement to acceptance groups 8, 14, 16, 39 and 62 (issue #7 items 35–39 and 60). The full app, production release and physical-owner acceptance are not complete.

## What the earlier actual build did

The [predecessor browser reproduction](https://github.com/aaminahhkhan/nag-engine/pull/22#issuecomment-8278336648) at 320, 390 and 430 px confirmed that X's stopped-history question fell back to generic conversation, its exact named route found no active routine, and the existing active-only overview explicitly excluded archives. Exact Agenda Finder could already open a selected saved archived occurrence but not its per-series history over a period.

## User journeys

- Ask X **Show my stopped routine history for the last 14 days**, or simply **Stopped routine history** (7 days).
- Ask X **Stopped routine history: Birch retired practice | 14 days** for a named series. When names repeat, the saved series settings, archive date, and record counts are visible separately; an explicit choice opens its own original records.
- Ordinary Agenda → Coming up → Routines → Review routine progress → **Stopped**. When there are no active routines, the empty-state button opens stopped history directly. Active and stopped views stay separate. From a named active history with no match, the explicit **Search stopped routine history** action keeps the requested name and period.
- X's existing quick-action menu now also offers **Review routine progress** and **Review stopped routine history**. Selecting a quick action only fills the composer.
- 7/14/30 saved profile-calendar dates include today. Four routine summaries per page; open a single history, select a date, return to the same overview and period/page. There is no Upcoming tab for a stopped series and no projected repeat dates.

## Data and safeguards

No new table, migration, stored copy, reward, task mutation, or restart. The existing active RPC and original exact Finder stay unchanged. The stopped source list is an owner-filtered, archived-only bounded query (501 rows as overflow sentinel); named filtering follows validation of every returned source. Each result carries its exact series ID, revision, settings and archive instant, and the detail revalidates that exact source before and after reads. Profile owner, saved timezone, current profile day, abort/generation and source checks protect all reads. Date range is explicit and bounded; maximum one original occurrence per date, distinct IDs, validated owner/series/date and known statuses. Each correction is validated against its original occurrence and original status; the newest saved revision is shown separately. More than 500 correction rows or any foreign/malformed/duplicate/orphan record refuses the read rather than rendering partial counts. No missing date is labeled a failure or counted as an actual occurrence. Original checkmarks, skips and rewards are untouched. The overview is relative to the current profile day; use the existing exact-date Finder for a record outside the displayed window. Overflow and unavailable reads show an explicit retry/refusal, not a fabricated summary.

The same existing Blue Hour history calendar, palette, readable period tabs, original/correction colors and button system are reused. Actual screenshots show the first complete actionable paper card at 320 px and the original/correction separated visually; no extra mixed-purpose panel.

## Actual evidence

| Evidence | Screenshot |
|---|---|
| 320 px stopped overview | [Open](evidence/stopped-routine-history/stopped-overview-320.png) |
| 390 px overview | [Open](evidence/stopped-routine-history/stopped-overview-390.png) |
| 430 px reduced-motion overview | [Open](evidence/stopped-routine-history/stopped-overview-430.png) |
| Named exact series, original skipped and personal correction checked | [Open](evidence/stopped-routine-history/exact-correction-320.png) |
| Second page of verified archive sources | [Open](evidence/stopped-routine-history/second-page-390.png) |
| Ordinary Agenda route | [Open](evidence/stopped-routine-history/ordinary-entry-430.png) |
| Foreign correction refusal, no misleading count | [Open](evidence/stopped-routine-history/foreign-correction-refusal-320.png) |
| Profile-midnight refusal | [Open](evidence/stopped-routine-history/midnight-refused-360.png) |
| Actually authored, checked, stopped and recovered after next profile date | [Open](evidence/stopped-routine-history/retained-stopped-detail-430.png) |

## Verification

- Four actual credential browser widths on the exact export (320, 360 midnight, 390, 430 reduced motion) passed the new archive route, duplicates, period/page, active/stopped and ordinary Agenda entry, original/latest correction, foreign source/correction refusal and retry, account isolation and no unintended writes. All four widths passed again after extending the test with 44px hit-tested controls, second-page detail/back restoration, a genuine quick-action draft/send and late read cancellation on a changed period; 45 distinct phone journeys overall, plus four repeat runs. The 430 existing authored stop journey also created and checked a real fictional routine, stopped it, advanced the fixture day, found the original archived occurrence and read the same original checkmark in the new stopped history. 320/390 stop regression passed, including cancel and uncertain receipt retry.
- Adjacent exact-export credential regressions: all 29 passed (authored stop 3, active overview 4, named calendar 3, ordinary history 3, upcoming schedule 3, exact saved routine record 4, Agenda Finder 3, named lifecycle 3 and dated status 3). All 12 synthetic phone checks passed (Chat Quick Tools, project brief, Later Agenda, previous-day recovery at 320/390/430).
- Core: 1,683 tests across 285 files; notifications: 50 across four files; fixture: 173; credential plan: 9. Both TypeScript checks passed. Isolated PGlite full migration chain verified owner/foreign/anonymous archive source, exact bounded occurrence and correction reads, original status preservation, newest revision and unchanged state; no database schema changes. A second full-chain PGlite exact named-task/Finder check passed (archived/materialized routines, exact date/name, correction, overflow, owner/calendar and literal name/linked RLS).
- Exact credential web bundle SHA-256: `71a335e18fc058a9ab651238995cd79f50c2ff62aa530e87c15f9395705913cc`.
- Exact synthetic web bundle SHA-256: `cb164c256c58328d3f3e2bc5bac9f0132d071a941adb8499caea0d0482f2f86a`.
- Exact signed-in Android export HBC SHA-256: `d7a798c5de9891124dbed5a2f3a2e21589de75b0371bac32c9c98dc2e9064f28`.
- Native domain scenario now explicitly opts into the existing fictional authored-routine stop contract (default fixture remains strict), opens stopped history from the empty ordinary Routines view and via X, checks no future projection/zero saved entries for an uncompleted stopped routine, and preserves the earlier wallet checks. Authored and exported; installed emulator and physical-owner acceptance are pending. No production data, private preview, main or other repo change.
