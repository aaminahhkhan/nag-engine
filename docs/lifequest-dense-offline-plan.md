# Offline guest plan — find and page saved tasks

Acceptance groups 2, 6, 7, 8, 13, 62; issue #7 items 36–37, 57, 60–62. Scope is the existing guest planner, not signed-in rewards, account import policy or production.

## Verified gaps before the change

On the actual guest entry from the normal sign-in screen, exact predecessor `59c70a902892f5a0805a18395bf848f06327eb47` displayed all 28 pending tasks at once and had no title/date finder or paging controls. A fictional local plan was built from an actual saved guest task, with 59 distinct valid records: 28 due/unfinished, 19 future and 12 previously checked. The same gap reproduced at 320/390/430px. A second genuine browser test held the normal Web Locks local write lock, tapped an unfinished local task at 23:59:59, advanced the same browser's local clock to 00:00:02, then released the lock. The prior version persisted the check with yesterday's date, even though the actual write happened after midnight.

## Changes in the ordinary app

* Today, Upcoming and History retain their original full-section counts and existing exact task actions. Dense sections render eight saved task cards per page, with a compact fixed count and accessible previous/next buttons. The list is not truncated; the last page or exact query reaches older/last entries without scrolling through the entire collection. Pagination clamps when the current results shrink; switching sections clears search and brings the new list to the first page. No new task cap, storage structure or import contract.
* **Find** searches the selected saved section by title or saved planned/next/one-off completion date, with case-insensitive matching and a clear action. An empty result says no matching saved task, instead of a misleading empty plan. Search and paging are local view state and do not write or transmit data. Editing a filtered task retains the exact updated title in the filter so the saved result remains visible. For duplicate titles, the existing card shows the relevant date/time, and the accessible task/actions also identify the date/time; same-date/time duplicates have an explicit ordinal within that group. Actual edits/checks still use the existing exact record ID and review guards.
* The existing guest check/undo now revalidates the actual local calendar day inside its locked storage commit, not just while calculating the proposed update. A midnight or peer conflict fails without changing any saved bytes. Current local date refreshes with the refusal and explicit reload, so the user can review the correct current day rather than acting on yesterday's displayed date. Nothing is automatically retried. The same offline storage, selected weekdays, review/overlap, check/undo and import semantics are preserved. No cloud or reward calls.
* Imported originals and their optional private text copy remain a separate history disclosure; the per-routine inline history excerpt still shows the latest 14 dates, and older recorded dates remain in the private copy. This release does not claim to rework those separate surfaces.

## Actual phone screenshots

| Actual screen | Evidence |
|---|---|
| Predecessor: no finder or paging | [320 baseline](evidence/guest-dense-plan/before-320.png) |
| Predecessor: queued midnight write recorded yesterday | [430 baseline check](evidence/guest-dense-plan/before-midnight-write-430.png) |
| Compact page controls and actual task | [320 standard](evidence/guest-dense-plan/today-320.png), [320×640](evidence/guest-dense-plan/today-short-320.png) |
| Two identically named tasks with distinct saved dates | [390 search](evidence/guest-dense-plan/duplicates-390.png) |
| Actual later history page | [430 history](evidence/guest-dense-plan/history-430.png) |
| Midnight refusal, current local date, unchanged saved bytes | [430 refusal](evidence/guest-dense-plan/midnight-refusal-430.png) |
| Real fictional sign-in: distinct guest and account-local review options | [430 separate queues](evidence/guest-dense-plan/guest-account-queues-430.png) |

## Verification


- Exact predecessor web bundle SHA-256 `322b1a828a89a109bed52cecb75c53f615e4e326b02a332651edf7fef0eedfad`; exact final v3 synthetic web `4f89540acfbf5d69200f09b76452458969bd783f937c728de33c5b6b3bf39fa0`, signed-in web `9f8564f538dc82dee096c4660f65b9ce3b465052709ed49280f6d7a88ad03076`, Android HBC `73baa80d3e0750bf613d5f532a8c3796d3c1f1461404a0973a571494e6c1a8fa`.
- Exact final primary test `guestDensePlannerBrowserSmoke.cjs` passed 320×700, 320×640, 390×844 and 430×900. Real entry, 59 saved records, first 8 of 28 rendered, exact last page, title and date search, distinct duplicate check and unchanged sibling, empty query, future read-only row, actual edited filtered item, history pagination, reload and no external requests. At 430, held Web Lock and advanced real fixture clock across local midnight: no byte changed, visible day became 24 December, explicit reload preserved bytes, no automatic retry. Baseline 430 recorded 23 December after 24 December began. All measured fixed buttons at least 44px, first actual task checkbox reachable at short height. Intermediate v1/v2 screenshots were reviewed and the control row compacted; final date refresh was verified on v3.
- Exact final adjacent synthetic tests (guest offline/import, private copy, timing) passed at all three normal widths: 9 additional journeys. Genuine fictional loopback credential guest-to-account onboarding passed 320/390/430, including optional setup, no early import, private guest copy before signup, retained local data, explicit import-later and independent account-local reconnect drafts (430). Total 16 distinct final browser journeys; repeat intermediate and predecessor journeys excluded. No original test assertion removed. The integration browser manifest appends exactly one script, previous 137 definitions unchanged (138 total), SHA-256 `71971789b239818cf8b78d1f48f4e1073fbf63075cfed916f5a2277c32b003e1`.
- The existing Android guest phase now creates seven further actual tasks, verifies first/last page counts, searches for the exact task and clears the finder. Final native HBC exported. No local adb/emulator; installed and physical-owner results are pending, not reported as passed. All 62 full release gates remain open. Main, private preview, production, schema, reward policy, room source and other repositories unchanged.
- Exact-final core 1,698 tests / 288 files, notifications 50 / 4, both TypeScript checks and browser/native script syntax passed. The full Python fixture/partition suite passed 173 tests. No database migration or reward policy change; no native installation is inferred from an export.
