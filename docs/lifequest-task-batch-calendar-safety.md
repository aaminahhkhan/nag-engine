# Calendar-pinned task reviews and exact receipt recovery

Issue #7 items 35–38, 42, 50, 57, 60–62; acceptance groups 3, 6–10,
13, 15, 39, 43, 62. Correctness across a profile midnight or a
second device's timezone update.

## What was wrong

The original date-only batch RPC accepted explicitly dated rows and an
owner/request ID, but did not check the profile timezone and review day
inside the same server calendar transaction. A client could confirm a
previously authored review just as another device changed the calendar.
If all proposed dates remained within the allowed future range, the old
RPC had no evidence that the calendar being reviewed differed. Some
plain single and multi-row drafts also did not pin a live calendar before
their confirmation. Recovered bytes were allowed to retry regardless of
the original calendar.

## Real app behavior

- X typed single tasks, plain/dated/important batches, mixed-plan tasks
  and selected-file task imports now carry the original owner, profile
  date and timezone into their editable review and immutable local
  recovery copy. The reviewed date and zone are displayed. The
  unsubmitted ordinary single draft holds its own scope, independent
  of a peer's damaged or uncertain batch; closing an unrelated local
  retry copy cannot erase that scope or the owner's edited draft.
- First plan preview (including selected weekday routines) has the same
  calendar scope; a previous unsent preview must be reviewed again if
  its calendar changes. The connected offline task-draft editor pins
  the exact new review before a canonical request. Offline authoring
  remains editable and local; a definite no-save result strips only the
  uncertain scope so the owner can review it again. A saved scope from
  another owner/day/zone cannot be used to park new offline work.
- A five-argument overload of the existing batch RPC acquires the
  same owner calendar lock as the historical task/calendar APIs, checks
  exact owner and request/rows, and looks for the existing immutable
  payload receipt **before** validating the review day and timezone.
  New saves require both fields and match the canonical profile
  calendar under that lock. There is no new task-creation, reward or
  notification path. The original canonical all-or-none creator is
  still the only writer.
- Lost response after commitment: retry the same exact owner, request
  and row payload, even across the next day or a timezone change.
  Existing receipt is returned without extra tasks. An old on-device
  recovery copy lacking calendar fields is readable and does a
  receipt-only check through the new overload. If no receipt exists,
  require a new deliberate review; never attach today's calendar
  silently. A mismatching row payload or wrong owner is refused.
- The separate historical three-argument endpoint is intentionally
  retained for existing installed clients; it cannot assert a review
  calendar it never received. The updated client always uses the new
  scoped overload, including receipt-only legacy recovery. Coordinated
  migration and client rollout, real deployed backend, real owner
  phone and full acceptance are still required. No production change.

## Evidence

The full real migration chain applied in isolated PGlite. New test of
the calendar mutation guard verifies wrong owner, stale zone/day even
for valid future dates, missing scope, rollback of a bad second row,
exact normal creation with zero XP/Coins/alarm changes, immutable
receipt replay after a real profile timezone change, legacy receipt
recovery, wrong payload denial and owner isolation. No real user
account, database, provider, data migration or production action.

A new actual credential browser scenario advances only the independent
fictional backend clock between the app's explicit review and real RPC.
The selected future dates are still valid on the new day, but no row is
created from the review of the previous calendar. After an explicit new
review the server commits both rows and the test loses the response.
Cold restore after another day confirms the original immutable receipt,
exact payload and one copy of each saved task. The isolated provider's
short-lived token does not implement a refresh grant; when it expires,
the test signs in through the genuine credential screen as the same
fictional owner, retaining the local recovery. It never seeds an account
or bypasses the normal app authentication.

The early single-draft regression uncovered by the pre-integration
320px browser was fixed by storing the ordinary draft's calendar on the
draft itself, not in the recovered batch's scope ref. Preserve the
existing test that closes a damaged/peer retry and then saves the
independently edited single draft. This is not a new AI feature or an
automated scheduler.

A subsequent offline regression exposed another genuine mismatch: after
a disconnected cold start, Chat used the live-profile fallback zone
while the offline draft queue used the last confirmed profile calendar.
For an account whose saved zone was Asia/Karachi, the two scopes could
disagree. Chat now receives the same last-confirmed owner calendar as
the offline queue while live Agenda is unavailable. This does not
pretend the profile is current, open any online write, or add an alarm.
The existing offline test asserts that the actual authored draft shows
the stored Asia/Karachi date, parks it locally, then reconnects and only
sends an explicitly reviewed current-calendar copy.

Final candidate combines the sibling Falling Stars background pause
checkpoint (parent `278c0603bca3240c38278c7fbd55ff6876675b9f`) with this
reviewed calendar change. Exact export SHA-256:

- Credential web: `1b532b78e0e08247104109240b0dde52b1f8459328b3b0dedb50da6f0fb70cd1`
- Normal signed-in synthetic web: `c478b1565b7de8c66253054e266d4e5eb0cf02ccf53bbb91dc0c5751e854f1a3`
- Android Hermes: `4476c884fba796d7a416703685c1259b7697db31bb6bdcb96823938bb869332a`

Core 1,361 tests / 228 files; mobile notifications 37 / 3 files;
Python fixture/partition tests 117; both TypeScript checks, JS/Python
syntax, full isolated calendar SQL and Android export passed.
Native multi-date task and task-file journeys now check the shown
review calendar before actual confirmation. Installed hosted and
physical owner evidence are separate, still pending for this candidate.
Previous task-file checkpoint `fbfce514` passed full hosted integration
52576352839, Agenda Android emulator 52576352819 and reward ledger
52576353047. That earlier result does not prove the current native build.

Final browser matrix (each actual entry at 320/390/430 px):
- Genuine credentials: peer-midnight/receipt recovery, dated list review,
  selected task-file import, independent mixed task/card review, and
  task-plan advice including time clashes and stale snapshot refusal.
- Normal synthetic auth: cached offline Agenda/refused automatic send and
  exact reconnect retry; single chat draft through damaged and peer
  retry cleanup; learning step to task; dated/plain batch and legacy
  receipt-only review; optional first plan with selected weekdays.
- Actual calendar label was visible at all three widths after pressing
  the existing review shortcut, with no horizontal overflow. The 390px
  screenshot shows two distinct future dates, the reviewed day and zone,
  and the actual selected-save control. First plan and offline cached-plan
  screenshots were inspected. No mockup or screenshot substitutes for
  the actual canonical save and readback checks.

**All 30 final width-specific browser journeys passed** (15 genuine
credential, 15 normal synthetic auth) on the exact final exports above.
The earlier intermediate failures identified the independently edited
single-draft scope and offline cached-calendar mismatch; the original
assertions and stronger calendar checks all passed after repairs.
