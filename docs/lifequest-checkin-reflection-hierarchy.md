# Morning and evening check-ins: reflection before optional planning

31 Dec 2026. Exact preceding canonical review source `23d709896a24a80dc6dbae41cdeb0f83d5559365`. This is a visual/usability improvement to a real whole-life workflow, not a new mood detector, mandatory journal, model, or release sign-off.

## Reproduction and actual phone evidence

A real fictional credential account (Returning River) opened X Chat and sent **Morning check-in** and **Wrap up my day**. On the preceding bundle, yesterday/tomorrow controls and the personal-day disclosure appeared ahead of the actual energy and private note controls. The note was off-screen or behind the fixed Save at every normal phone width. It was possible to save an empty check-in without seeing the optional reflection controls.

| Width × height | Morning note y: before → after | Evening note y: before → after | After Save top |
|---|---:|---:|---:|
| 320 × 700 | 747 → 440 | 816 → 459 | 637 |
| 390 × 844 | 763 → 456 | 813 → 456 | 765 |
| 430 × 900 | 772 → 484 | 841 → 484 | 793 |

The note is 80px high. All four energy choices are in one row with 44px height and at least 60px width on the smallest fixture. All top-of-screen images are unscrolled actual app screenshots with fictional data. Compare:

- 320px: [morning before](evidence/checkin-reflection-hierarchy/before-morning-320.png) / [after](evidence/checkin-reflection-hierarchy/after-morning-320.png), [evening before](evidence/checkin-reflection-hierarchy/before-evening-320.png) / [after](evidence/checkin-reflection-hierarchy/after-evening-320.png).
- 390px: [morning before](evidence/checkin-reflection-hierarchy/before-morning-390.png) / [after](evidence/checkin-reflection-hierarchy/after-morning-390.png), [evening before](evidence/checkin-reflection-hierarchy/before-evening-390.png) / [after](evidence/checkin-reflection-hierarchy/after-evening-390.png).
- 430px: [morning before](evidence/checkin-reflection-hierarchy/before-morning-430.png) / [after](evidence/checkin-reflection-hierarchy/after-morning-430.png), [evening before](evidence/checkin-reflection-hierarchy/before-evening-430.png) / [after](evidence/checkin-reflection-hierarchy/after-evening-430.png).

## What changed

- Same paper day summary and factual counts, followed by a calm sage **Your moment** card with four balanced energy choices, readable private note and explicit privacy explanation. The optional focus selection is grouped on its own paper surface, followed by an explicitly optional planning heading and unchanged meeting/card/day/care paths.
- Existing deadline, daily exam and chosen project check-in cues remain genuine, scoped and dismissible. They no longer interrupt the initial reflection card; the energy low/mute/scheduled quiet rules remain unchanged. Other chosen check-ins, day history, tomorrow's actual Agenda, unfinished-task review, personal-day details and direct Agenda/study navigation are preserved.
- Save remains a single fixed primary control; calendar replacement warning remains before the editable content; no mandatory energy, note, focus or planning. No new storage, mutation, export, reward, notification, server logic, or external data. Same exact private save and stale/owner guards.
- Existing genuine credential evening carryover test now verifies initial unscrolled full note and energy above Save, actual hit-test, one balanced 44px radio row, focus below note, then all prior draft/cancel/exact move/no duplication/reload assertions. Existing Android returning and care flows add actual initial reflection heading/energy capture before scrolling; installed results pending.

## Final exact exported code

- Credential web SHA-256 `44d2bab96b8728ef0bdb998ab5a22120649005b52e37f894f38a15202821d373`
- Synthetic signed-in web `a9708c0499e5325524832b91ee896e4788ba3055447e3b3b767b9238ff0a743f`
- Android Hermes `3e43625d6efda437248b04015faff51bd6d5a97bfec5c9806bb658057f8bef8f`

Core 1,568 tests / 265 files, mobile 49 / 4, Python 165, both TypeScript and syntax/diff checks passed. Credential manifest still 150 groups, SHA-256 `3b030281f78df9ffd3913240bbdcb1fd941f52c1ecfe33ccb751629a52e40778`; existing genuine scenarios strengthened rather than duplicated.

**24 distinct final browser journeys passed:** 15 genuine credential (evening carryover, private recovery, authored exam cue, chosen project check-in, full owner day journey, each at 320/390/430) and nine synthetic signed-in (daily review, daily exam cue, and full Blue Hour navigation at respective 320/390/430 or 360/390/430 widths). The preceding baseline, first candidate with four energy choices wrapping at 320px, final geometry-only probes, and repeated stronger carryover runs are excluded from that count. Actual screenshot inspection found the 320px row wrap; the final layout uses four balanced touch targets with compact spacing. Full owner/day journey verified onboarding, genuine tasks/plan/protected time/rest/exam/care/timer, reflection, history, private date and other-owner journeys.

Latest hosted inspection: preceding 72c5807c integration (52956898360) core and signed-in build passed; eight phases queued; 4f9ba6ff integration (52960710638) signed-in build passed, core running and phases queued; 1bc405ed (52965361655) and 23d70989 (52969487528, signed-in Android 52969487544) still queued. No new actual non-room failure was available. Native execution of the added initial-view assertions, physical device/owner acceptance and deployed backend remain open. All 62 groups remain in scope; no main, preview or production changes.
