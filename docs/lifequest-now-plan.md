# X: Now & next — verified saved plan, not guessed free time

Review scope: LifeQuest only; exact predecessor `ae3cd243d85e4b7136e964963dfcadcc12fb1427`. Acceptance groups 12–16, 19–22, 25, 39 and 62; issue #7 items 33, 35–41 and 43. This is one real daily-planning journey, not completion of the full application or release.

## Why

Amina asked for X to help with her actual schedule without filling every free moment or claiming to know where she is. In the [actual predecessor reproduction](https://github.com/aaminahhkhan/nag-engine/pull/22#issuecomment-8279360059), 320/390/430px fictional accounts saved a rest window 10:55–11:20, verified that Home showed it, and then asked “What should I do now?”. The previous Chat returned “I didn’t quite get that” and ignored the saved window.

## Actual user flow

- Ask **What should I do now?**, **What’s on my schedule now?**, or **Show my now and next**. Quick actions → Today → **Now & next** opens the same focused view. No additional conversation template or model is required.
- **Right now** displays verified saved task/routine, study and protected windows that cover the current profile time. It does not claim the person is actually working. Multiple current windows and an upcoming start overlapping a current window/focus timer are explicitly identified.
- **Next saved time** shows the earliest verified start today, including a study block in Cards only. A planned repeat without a saved occurrence is explicitly labeled a routine plan, not a checkmark. An unresolved clock or missing duration is identified instead of guessed. Multiple equal-start/current records are counted accurately; the first three are shown and the rest stay in the full Agenda.
- **Still on your list** distinguishes pending timed tasks whose known window passed, unscheduled tasks, and untimed study blocks. No automatic missed result. Deadlines, targets and all other records remain in the ordinary Agenda/Card views.
- The fixed primary action opens today's ordinary Timeline only after a fresh matching review. If no current commitment, running focus or unresolved time exists, **Tell X how much time I have** returns to Chat with an editable, unsent free-time prompt. The existing free-time review still owns the choice of rest or one realistic task; no gap is automatically suggested or scheduled.

## Reliability and privacy

Uses the existing bounded owner/calendar-authorized read-only `reviewed_agenda_plan_snapshot` RPC and exact profile date, session and timezone checks. The verified local protected and study plan is checked before and after the read; no local private data is sent in the RPC. A private reminder can appear only as neutral **Private time** with no title, time, dose, instructions or identity; no identifying fact is added to retained Chat. No inference of free time, location, activity, completion, emotion, XP or Coins. The screen expires at the earliest current/next/timer boundary or within two minutes, and refuses stale source, foreign account, calendar rollover, background return and held/cancelled reads; explicit refresh checks again. If an owner just signed in and plan data is still loading, a direct natural request opens the waiting view and then checks when ready instead of requiring a second request. Real unavailability shows an explicit refusal. The Timeline handoff re-reads the exact task rows and verifies local sources before navigating; changed data requires another review.

## Visual and functional evidence

| Actual fictional phone screenshot | Evidence |
|---|---|
| Prior generic reply during a saved rest window | [320px before](evidence/now-plan/before-320.png) |
| Active rest, next saved task, visible primary button | [320px after](evidence/now-plan/active-rest-320.png) |
| Reduced-motion next time and overlap warning | [430px](evidence/now-plan/active-rest-430.png) |
| Real clock enters rest and task overlap; actual card-only study next | [390px](evidence/now-plan/actual-overlap-390.png) |
| No active saved window is not free time; editable duration prompt | [390px](evidence/now-plan/next-study-390.png) |
| Exact current-day ordinary Agenda Timeline | [320px](evidence/now-plan/agenda-handoff-320.png) |
| Foreign snapshot refused; no assumed entries | [320px](evidence/now-plan/foreign-refused-320.png) |
| Peer-changed task rows before handoff refused | [320px](evidence/now-plan/changed-refused-320.png) |
| Actual profile midnight hides old day | [360px](evidence/now-plan/midnight-refused-360.png) |
| Private reminder name, dose, and clock not shown | [430px](evidence/now-plan/private-next-430.png) |
| Distinct credential account does not see earlier records | [430px](evidence/now-plan/other-owner-430.png) |
| Existing Timeline clear control is visibly separate and hit-tested at 360px | [360px](evidence/now-plan/timeline-clear-360.png) |
| 106 actual pending untimed tasks, one compact summary | [390px](evidence/now-plan/dense-overview-390.png) |
| Complete dense-day list, bounded 40-row page in Agenda | [390px](evidence/now-plan/dense-timeline-390.png) |

## Verification

- Exact final 320/360/390/430 genuine-credential journeys passed: real authored timed/untimed tasks, protected rest, authored card-only timed study, private reminder, current/next overlap, real elapsed calendar advance, two-minute expiry, explicit free-time draft, 44px hit-tested fixed primary control, actual Agenda handoff, owner/foreign/stale and cancelled held-read refusal. Actual other-owner immediate natural read waits for data and displays only that owner's saved plan. Both four-width previous v2 and v3 complete primary runs passed too. The adjacent existing Home window browser suite recorded one intermittent 360px assertion that the existing Show full timeline target did not meet 44px; its same-build repeat passed. The shared focused Timeline clear control now has explicit 48dp minimum height and width, with added hit testing (no relaxed assertion), for a margin against fractional web scaling. All four exact final Home-window journeys passed; the 360px full Timeline control now passes its measured size and hit-target check. Separate exact dense-day 390px test verified 106 saved unscheduled tasks in a compact count (no 106-row chat spill), with the same date opening 40 of 106 matching entries in the full Agenda; no unintended writes. No unintended business writes or external requests.
- **53 distinct exact-final phone-browser journeys passed:** 28 actual credentials (4 primary, 1 dense, 23 adjacent: 4 Home saved window, 4 direct saved free-time task, 3 realistic free-time task/study, 3 natural current-day task/high-volume handoff, 3 weekly workload, 3 named protected calendar, 3 Agenda focused quick-time/rest), 12 synthetic (Chat Quick Tools, Project Brief, Later Agenda, Previous Day Recovery at three widths), 13 isolated offline (Day Check-in 3, Agenda Time Zone 3, Agenda Appearance 4, Guest QA Entry 3). Three exact predecessor reproductions and the earlier primary repetitions are additional, not counted as final distinct journeys. The earlier Day Check-in harness invocation used a non-fixture synthetic export and reached sign-in; it was rerun on the intended isolated offline internal-preview export, passing all three widths. All exact-final credential exit codes were zero.
- Core 1,688 tests / 286 files, notifications 50 / four files, Python fixture 173, both TS, manifest plan nine. Isolated full-chain reviewed Agenda snapshot/batch SQL passed, including a repeated current-day read, explicit archived and settled exclusion, foreign owner/zone refusal and unchanged wallet. No migrations added.
- Exact signed-in web JS SHA-256: `8cc933b33e0b671864e0d76932c9dd135c5b9f1397707824629484383a0f2c76`.
- Exact synthetic web JS SHA-256: `88a2faca8d7fd76fcf6c2f290ae2e66a0c5de14eb34dbba0af63f22becd9ed02`.
- Exact signed-in Android HBC SHA-256: `a5e1e6d5af777712f399136cde127a0141966c100a5db850420dcdd7ba0906e7`.
- Exact isolated internal-preview offline-web JS SHA-256: `579b50802e38b5a3da63efb715e57a952de223ad17a25c05b601e9e358c36d1b`.
- Native scenario added immediately after the actual authored current University window (before the existing leaving-early review), reads the current saved window, closes and preserves the rest of the installed test. Android bundle export succeeded; hosted installed emulator and physical-owner acceptance are not proven. No production, private preview, main, other repository, or Room source changes.
