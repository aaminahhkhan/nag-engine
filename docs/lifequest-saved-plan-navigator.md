# Saved Plan: quick section navigation, 26 Dec 2026

A selected distant date can contain more than 20 one-off continuations,
more than 20 earlier routine windows and routine starts, plus study,
deadlines and protected/private/prayer windows. The previous actual 390px
build required long scrolling from the date controls to the relevant group
and back. The new full Saved Plan keeps a compact persistent selected-date
strip with one **Jump to section** control. Its on-demand two-column menu
uses the existing Blue Hour information, care, progress, deadline and privacy
colors; it is closed by default. The menu links to date controls, saved tasks,
earlier tasks, routine plans, study/deadlines, protected time, private
reminders and prayer windows. All destinations are existing read-only sections.

Anchor offsets use committed layout and update as earlier groups expand/load;
nested private/prayer anchors are relative to the existing protected panel.
A scoped request token and current date/mode/owner identity discard stale
scheduled scrolling, and date/mode changes close the menu and reset to top.
Direct navigation is immediate, works with reduced motion, and does not
remount or refetch loaded sections. The saved-task target is disabled until
the canonical page is verified. Privacy and prayer disclosures remain
explicit, not auto-opened by navigation. Existing edit/create/pagination,
owner/calendar checks and provider consent are unchanged.

## Reproduced CI defect

Exact prior 403ac88 integration run 51971316564, shard 7 job 160687001243,
failed because protectedTimeBrowserSmoke still expected the old seven-day
refusal after the new natural far-date read. All other seven shards and
core/offline/build passed. Updated the stale scenario to assert the real
seven-day advice limit ("What should I do on ...") rather than the now-valid
saved-plan read; the dedicated Later Agenda journey actually verifies the
new far-date query. No change to runner, timeout or test coverage.

## Test evidence

- Previous exact baseline index-8fa09a5b38e6c53a8e41e8562c6d8ed0.js
  SHA-256 b7fa381962e41eedebaa3b03118abf33e0435159fb74d90303f910871ed87c18;
  actual 390px before screenshot inspected.
- Actual corrected export before incoming room-only sibling update:
  index-8b5f3414c3bd63314b2801b69de681d6.js SHA-256
  d5cbac5469c05cd9f510eceb4ef5cf87e6ebcac659cf5ffbbcc615b309c5168c.
  Nine browser journeys at 320/390/430 passed: Later Agenda including each
  of eight section destinations and actual viewport positions, 44px targets,
  no automatic disclosure/query, no scroll-induced reload of 23 already
  loaded routine rows, date/mode reset, account isolation, pagination, review,
  protected time and reviewed one-off edit.
- Fictional credential owner-day complete at 390px on
  index-57bfd23ab9af48228684c4a34d902eb4.js SHA-256
  51b6fb20486280c88b4af182e12261979e90522144a2c4674b3d245f9b1d7132.
  Actual signup/owner isolation, natural future date, exact plan and optional
  private/prayer flows pass with the navigator present.
- Both typechecks, 923 core tests / 168 files, 28 notification, 73 Python
  tests, syntax and diff check pass.
- Preserved concurrent 7fb25b8 room keyboard-focus fix (only XRoomScene
  and roomIdle test). Exact combined local export
  index-f763128d995ac8be756b57c7271ad176.js SHA-256
  cd13da37aa69937e00c64075cd95020bbd9b43cddea3cb7d79ad994e0a99e5b8.
  Final combined browser details recorded below. Native domain journey now
  taps section link and checks the routine heading before scrolling for rows;
  hosted execution pending. No main/private preview or production changes.
  Final exact combined candidate passed all nine phone-width journeys again
  (Later Agenda, corrected protected-time assertion, reviewed one-off edit).
  Combined mobile typecheck and syntax checks pass. Actual 390px combined
  menu inspected; 320px and reduced-motion 430px exercised.
