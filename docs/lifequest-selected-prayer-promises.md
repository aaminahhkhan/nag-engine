# Voluntary selected prayer record promises

Promises → Prayer → One prayer selects a named prayer, then Saved mark or Within window. This checks the actual LifeQuest record, never the user's faith or whether they prayed outside the app. Tracking must be enabled; the first eligible prayer window starts after the promise was created. The same exact request and single-active-prayer-contract protections apply. No immediate reward or automatic prayer mark.

The private evidence helper checks owner, selected prayer, original date, stored window and actual marked timestamp; missing, disabled, unfinished or contradictory evidence produces no result. A saved mark mode may recognize a late mark; within-window mode requires consistent recorded timing evidence. Settlement waits until the original profile day has closed and the selected window has ended, including Isha crossing midnight. Existing all-five contracts retain their behavior. No retrospective correction is implied by a changed prayer mark after a stored result.

## Verification

- Both typechecks, 589 core cases.
- Full-migration isolated PostgreSQL: exact owner and selected name, disabled tracking, first window already open, late vs within-window, actual in-window Isha mark after midnight and once-only settlement; all-five, selected task and vow correction regressions passed.
- Signed-in synthetic browser 320/390/430 px: actual disabled state, choose named prayer and timing, review, owner-specific save and reload, previous task/promise handling. Narrow choice and review inspected.
- Hosted exact-head results and physical owner acceptance pending. No production or private preview changes.
