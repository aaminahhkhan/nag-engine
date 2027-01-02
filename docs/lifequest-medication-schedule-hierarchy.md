# Private reminder schedules: put the records first

31 Dec 2026. Canonical review parent `4f9ba6ff4571338795c5c5217a1ba0c72ba11491`. This is a focused screen-hierarchy and regression repair, not a medical feature, new scheduling logic or release sign-off.

## Reproduced on the preceding actual credential build

A fictional owner used **X → Private reminder → written dose/unit/source → Save → Open private reminders → Saved schedules**, not injected schedule state. On phone-sized browser entry the same existing safety guidance, separate device status card, separate queue panel and metadata consumed most of the viewport before the actual saved schedule. At 320px the first schedule was below the 700px screen.

| phone width × height | old first schedule label y | new label y | new Pause bottom |
|---|---:|---:|---:|
| 320 × 700 | 747 | 518 | 657 |
| 390 × 844 | 746 | 517 | 639 |
| 430 × 900 | 740 | 528 | 650 |

Actual screenshots, no scroll-to-result before capture: [320 before](evidence/medication-schedule-hierarchy/before-320.png) / [after](evidence/medication-schedule-hierarchy/after-320.png), [390 before](evidence/medication-schedule-hierarchy/before-390.png) / [after](evidence/medication-schedule-hierarchy/after-390.png), [430 before](evidence/medication-schedule-hierarchy/before-430.png) / [after](evidence/medication-schedule-hierarchy/after-430.png). The secondary phone check is visually distinct from ordinary purple schedule actions. [Expanded browser panel](evidence/medication-schedule-hierarchy/390-expanded-alert-panel.png).

## Changes and retained guarantees

- One saved-schedule heading and grouped card. The full original caution about written instructions, uncertain outcomes and not taking another dose stays visible before any schedule. Actual blocked/failed alert warning and permission action stay prominent; coverage warnings are not hidden.
- The same queue review now has a compact secondary entry and explicit device-status copy, with the existing expanded read-only result, close/recheck/expiry/stale/foreign-owner safeguards and truthful Android-only message. Nothing auto-queries the phone on screen entry. Ordinary Today/opened-slot safety panel remains unchanged.
- All filters, exact schedule status, written dose/clock/zone/source, pause/resume, replacement and immutable correction history remain; privacy and no-reward explanation follows the list, and each row still identifies its saved timezone. No new task, intake or reward; no changes to scheduler, server, storage, permissions, medication advice or external data.
- Existing genuine credential queue test now checks unscrolled first row and full 44px Pause target, ≥44px secondary alert-check target, ≥4.5 contrast, keyboard opening at 430px/reduced motion, preserved prominent safety and status, inactive/current/all filters, explicit read-only expansion/close, actual peer invalidation, second owner and zero private/network/business writes.
- Existing installed Android care phase takes a top-of-screen capture before scrolling the schedule row and keeps all actual pending OS alarms, replacement, history and filter assertions. Native execution still pending, not claimed from a web/Hermes export.

## Actual hosted regression

Integration run [52949563594 phase 0](https://github.com/aaminahhkhan/nag-engine/actions/runs/52949563594/job/163952049489) failed at `protectedTimeBrowserSmoke.cjs:101`: the new focused ordinary task offer intentionally suppresses unrelated management shortcuts. The previous test tried to tap **Manage protected time** while the offer was active. Repair the journey, not the product rule: assert the focused offer and absence of the management action, tap **Clear suggestion**, then follow the ordinary protected-time route. All existing edit/cancel/reopen/remove, stale peer/owner/time and reward assertions retained. The amended test passed all three widths on the prior bundle and on the new exact synthetic bundle. Earlier 238f6579 integration all eight signed-in phases passed; 9a7577d core and signed-in build passed, remaining phases queued. Most recent heavier workflows queued; installed acceptance open.

## Exact builds and results

Four exported bundles from the final product source:
- credential web SHA-256 `02f4e65726cb6d721f9b799de2a2f7d99b732c95a071d0bacf51e4f6f5e760c0`
- synthetic signed-in web `73894135bcf4c36d26a319608a6cc73f5a7b3b89c9fd42d1b159e7b468438da3`
- gated internal fixture web `ef8eef21573b0037be481d1cbb98a8fed73baa0b218c415acaea229de42f3b1b`
- Android Hermes `4ebadc1825d450990f596eff8a5c584c0347a203689b8ee511609d592d1caacc`

Core 1,568 tests / 265 files, 41 notifications / 3 files, Python 165, both TypeScript, JS/Python syntax and diff checks pass. Credential manifest 149 groups unchanged (SHA-256 `6dd15e3274c0575d91154bde628880441799b16a851fe287630175cd48f7a428`). Existing registered test strengthened instead of creating a duplicate group.

**27 distinct final browser journeys passed:** 15 genuine credential (queue, natural named reminder, weekdays, replacement, history at 320/390/430); nine synthetic signed-in (protected-time, private reminder chat at 320/390/430, full Blue Hour at 360/390/430); three gated internal Android-shaped queue fixture cases. The baseline before images and earlier test-only repair rerun are excluded. Initial fixture executed against the gated-off synthetic build and incorrect default Blue Hour port were harness invocation mistakes; reruns on intended exact bundles and URL passed. All 62 groups still require the complete owner/physical-device/deployed acceptance; no main, private preview or production changes.
