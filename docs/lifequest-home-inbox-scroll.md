# Keep Home and Agenda recovery notices in the reading flow

Acceptance groups 2, 3, 6, 7, 8, 12, 13 and 62 (setup, owner-controlled offline recovery, Home/Agenda usability and actual visual evidence). None is marked release-complete.

## Reproduction on the exact predecessor

On `dc992897307a03b31c9b9d8c6e2a6ff38a0160dd`, a fresh fictional account kept a real local guest checkmark, deferred its import, then saved an account-local draft during an actual simulated network interruption. On reconnect, the two independent recovery actions and the optional first-plan invitation all appeared above Home's identity header as fixed chrome. Their combined height was 195px at 320×640, 390×844 and 430×900. The usable Home scroll viewport was only 187px at 320×640 (359px at the other two widths). Scrolling could not move the fixed notices. This is particularly distracting when a person wants to use Home normally rather than resolve these optional reviews immediately.

## Change

The existing guest import and account-local review card is now inside the normal Home and Agenda reading lists. On Home, the optional first-plan invitation shares the same scroll flow, below the persistent identity/status header. Both are ordinary rounded cards, with their existing actions, labels, colors and review boundaries. On Agenda the recovery card appears before the ordinary task content, below the fixed header and tabs, without rendering the first-plan invitation. Dedicated full-screen recovery views retain their own controls. No auto-import, reward, data write, new route, dismiss-by-swiping, or policy change. If neither notice is needed, there is no empty wrapper.

## Actual screen evidence

| Phone | Before | Updated Home | After scrolling | Agenda |
|---|---|---|---|---|
| 320×640 | [Before](evidence/home-review-inbox/before-fixed-320.png) | [Home](evidence/home-review-inbox/after-top-320.png) | [Scroll](evidence/home-review-inbox/after-scrolled-320.png) | [Agenda](evidence/home-review-inbox/agenda-320.png) |
| 390×844 | [Before](evidence/home-review-inbox/before-fixed-390.png) | [Home](evidence/home-review-inbox/after-top-390.png) | [Scroll](evidence/home-review-inbox/after-scrolled-390.png) | [Agenda](evidence/home-review-inbox/agenda-390.png) |
| 430×900 | [Before](evidence/home-review-inbox/before-fixed-430.png) | [Home](evidence/home-review-inbox/after-top-430.png) | [Scroll](evidence/home-review-inbox/after-scrolled-430.png) | [Agenda](evidence/home-review-inbox/agenda-430.png) |

All three exact predecessor reproductions and all three exact final actual fictional credential journeys passed. The final browser cases assert both cards belong to Home's actual ScrollView; both scroll away by >40px; the identity header and main dock do not move; the reading area is at least 42% of each viewport; Agenda retains only its independent recovery card within its actual scrolling panel. Selecting account-local review opens the exact saved draft, never guest import; closing that review does not delete guest records. Subsequent guest import review still opens the original checked task and can be deferred with identical saved bytes. No import, creation, award or external request occurs. No browser errors, failed HTTP responses, or horizontal overflow. 430 uses a UTC device with Karachi profile zone and reduced motion. Screens were inspected at the short 320 and ordinary 390/430 widths.

Exact predecessor credential web JS SHA-256 `b8ced02ce2540a9814e7cc1c4927ae67197f04db4155193cf551bb329bac2901`, final credential web JS `15e6288fa1006eed803d1c89b7b74bda6b8a15e6123f9c243026977c5738c491`. Credential manifest appends only group 200: previous 199 definitions unchanged, verified plan digest `cb63175b3705c61762c2061e51bc3cd347e8de0989c83aa74da92c570af4f493`.

## Separate CI clarification

Historical [integration run 52687494293](https://github.com/aaminahhkhan/nag-engine/actions/runs/52687494293), exact commit `108fd76b7bb28d95359fef717b7b28548fbd5cab`, job 163056044059: raw logs at 05:39:06 UTC show the Python integration-ledger unit test deliberately simulating a Blue Hour child exit 124, alongside dummy aaaa/bbbb receipt identities. This was **not an actual Blue Hour browser run failure**. All eight actual signed-in shards and build passed. The separate real failing step at 05:46:01 UTC was `roomFurnitureCloseupBrowserSmoke.cjs` (360px rotated lower edge must be touchable above drawer information). That historical Room gate remains independent of this Home change; no Room code/test altered. The ledger unit test now captures its own simulated output, explicitly asserts the intended FAIL(124) output and exact failure receipt, and removes the misleading dummy PASS line from real CI logs. Actual CLI diagnostics and fail-closed ledger behavior stay unchanged.

The local predecessor broad Blue Hour regression passed 360/390 but the workbench 180-second process limit interrupted 430 while other jobs were running. This is distinct from the historical hosted simulated timeout and does not prove an app assertion failure.

## Build checks

- Original unmodified-mode guest/onboarding scenarios also passed at 320×700, 390×844 and 430×900, including independent queues at 430.
- Core 1,702 tests/288 files, notification 50/4, Python 173 (including ten integration ledger units), both TypeScript checks, syntax, manifest partition and diff checks passed.
- All three exports succeeded. Synthetic web JavaScript SHA-256 `2ca8fe6c174e2787e61dfaab390965d7c7f2adf7736f29a79376436b5e3a0510` (independently repeated identically); isolated Android Hermes `79ca235a1b2bcc47510a8ab43a2b02304ac7dda8e42ca0020763e1fd6114c017`. Android export is not installed/native/physical-owner verification. No real user data, production endpoint or deployment used. Main and private preview remain untouched.

- Exact final full Blue Hour synthetic browser suite passed all three original 360/390/430 viewports with its app assertions unchanged. It took 201 seconds on this local workbench using an explicitly longer 300-second diagnostic process budget, versus the prior local interrupted 180-second run. This demonstrates the broad app assertions passed, not that the unchanged hosted 180-second budget has been certified on this candidate. No hosted test timeout or workflow rule was altered.
- All three original delayed Home navigation scenarios, all three focused Home scenarios (fixed dock, exact routes and completion/undo), all three Home visual-state scenarios and all three genuine offline detail journeys (cold offline/reconnect, one owner edit, lost-response exact recovery, no duplicate writes) passed with their existing assertions. This makes **21 distinct exact-final browser journeys passed**: nine actual fictional credential journeys (three new + three original setup + three offline detail), twelve synthetic journeys (four existing suites × three widths). The three predecessor reproductions are separate and not counted among final passes. No additional native test was authored; real installed/native/physical-owner acceptance, fresh hosted results and all 62 full release gates remain open.
