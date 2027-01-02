# A reachable quiet-study planner

## Actual starting problem

The exact unchanged review build cf304e31f42235f038733f352bfef10185287e2a already had a useful quiet-study planner (single/multiple dates, selected exam order, real availability, private/protected commitments and explicit save). But on the ordinary Study tab, the only **Plan quiet study time** control sat *after* the study-session list, including the upcoming and completed groups. It was not visible alongside the actual next focus action. The 320/390/430px signed-in test authored seven real chapter-linked study sessions, two today and five tomorrow. The measured closed planner button top y-coordinate was 1386/1352/1380px, while the scroll stream ended at 623/751/779px respectively. Opening the planner required discovering it roughly two screenfuls down. Actual baseline screenshots show the complete current-study card at the top and a separate planning card after upcoming rows. A second reading used the same mixed authoring scenario as the new test (two exams, two projects, seven saved study sessions).

This is an actual navigability issue, not a missing scheduling algorithm or a request to create a second planner.

## Implementation

- Ordinary Study now presents one compact secondary **Plan times** action in the Study sessions header, with the full existing accessible label Plan quiet study time and a hint about untimed study. The blue linked-study summary and berry **Focus** action still lead; no new panel before the primary work. At narrow width both actions are visible and independently tappable. The existing whole-week planner is the one and only destination, not a duplicate, mock, or replacement.
- The ordinary closed planner doesn't render a second far-down trigger. One explicit entry request opens that same mounted planner, preserving its existing live owner/day/zone guards, exact remote reads, selected-date/priority logic and confirmation. A request is consumed only once and not replayed by a keyed owner/date remount. Existing focused selected-study, named revision and chat-provided delayed/multi-day routes keep their existing behavior; exceptional closed notices are retained.
- An in-progress inline study edit disables the new header action; unsaved duration or date input is not discarded. Closing or canceling the actual planner returns to Study, and a keyboard activation moves focus to its real heading, then back to the entry after manual close. Successful saves retain the existing focused receipt/Study return. No new scheduler, task, alarm, reward, model, schema or production change.
- Native QA adds an explicit, no-scroll header-entry open/close capture to the existing installed native_study_order path, after real competing exam blocks are created and before its original direct-X, custom ordering, saved time and card-only assertions. Authored and syntax validated; no installed result is claimed yet.

All 62 acceptance groups remain open for deployed/physical-owner and full release validation. No main, private preview, production data, other repository, paid service or room art/gameplay changes.

## Local evidence

The new credential-170 group appends to the existing 169 groups without altering any earlier definition. It uses actual fictional credential sign-in and authoring of two exam cards, two project cards, and seven chapter-linked blocks, three today (70 minutes) and four tomorrow. The actual 320/390/430 screenshots show **Plan times** and the actual **Focus** button simultaneously before scrolling. Their 44px+ geometry and hit-test are measured. 430 uses reduced motion and keyboard Enter; the actual active element moves to the heading and returns to the original entry on cancel.

- Opening an existing chapter-linked edit and changing an unsaved duration blocks the planner; cancel preserves exact authored card bytes. Opening and closing the one planner makes no snapshot or data write.
- Review an actual 12:30–13:00 window, select the second exam's preferred order, and confirm only its exact 30-minute Networking block fits. The first cancel changes nothing. Fresh review and deliberate save set only the original selected session's clock to 12:30, no reminder and no completion, while other exam sessions and projects remain byte-equivalent. Cold reload opens Agenda on Today as before; selecting Study reads back the saved time and header without auto-opening the planner. Exact snapshot requests pin owner and calendar, zero automatic task/reward writes, external calls or page errors.
- Two early new-test-only setup corrections were necessary: a chapter-linked topic is intentionally read-only, so the draft guard now edits its valid duration field rather than forcing the topic; the app's normal cold Agenda starts on Today, so the test explicitly selects the actual Study tab before asserting readback. No product workaround or removed acceptance assertion, and all widths were rerun.

### Exact final evidence — 1 January PKT

Like-for-like mixed predecessor measurement (2 exams, 2 projects, 7 blocks; 70 min today): old planner y=1549/1408/1436 at 320/390/430, while the respective stream bottom was 623/751/779. All six mixed before/after top screenshots inspected, plus actual old bottom planner, new open planner, selected review and saved readback/receipt. The new entry is directly beside the heading without displacing the prominent Focus action outside the viewport. At 430 keyboard focus was explicitly checked in both directions.

21 exact final width-specific browser journeys passed (12 actual fictional credential, 9 synthetic). Credential: new StudyPlannerEntry, unchanged StudyFilter, StudyOrder and NamedRevision at all three widths. Synthetic: unchanged PerDayStudySlots, StudyClockReview and ChatMultiDayStudySlots at all three widths. The six baseline width inspections and exploratory candidate runs are excluded from this count. 1,619 core/270 files, 49 notifications/4 files, 168 Python tests, both TypeScript checks, 3 exact exports, manifest plan, JS/Python syntax and Git diff passed. Installed native path authored, not executed on this head.

Exact SHA256:
- Prior credential web 2c91100edb3cc3bd191ad30b350018145b263d6324d4b2ceabd40a9101b9ef17.
- Final credential web 00c27aa96736bfeccef008137df64e02901f3e572dcd84ada87a3e7f08d8258d.
- Final synthetic web 4ac1717b16ea526e0c3216ca9c6b586babf8a857a23ec421e0b6f8c849c4c264.
- Final Android Hermes f222b27435e7b4138ce9bf4f838461b03049478c5d896043800305ff68c4d477.
- Manifest 170 3467343ff85d3e4d0bdb3513482306bd972eaabadfd0e405e4fdbbb7d02a768e.
- Actual mixed before top 320/390/430: 64fd7079ae03e5fe85b1f1b81fe677cdc683dda9ce064e997d23182d14e9df2e / 5ee0443fec50d7dfe6dbc6d621b79056d4d68a7933820aaf3c577921919ce557 / c1c1a99ba9be09704c66b1fea8a5ef913d71caa5c4d3cbfae4c2061e9136f5ea.
- Actual mixed final top 320/390/430: 69cd11f0c4af99cfaa9d7de96097cdc55c5811640b5bbc2d386ae0a2a70af0f3 / 56ec7ec673d2a988bca04daf1c8928909e7005950472715e365518378113e8d2 / 5e99c48c3f8eeb1e550bc93f02e2c05eabefe4697b90dd375e7c786e2ded2347.
- Actual final selected and saved 390: 3c4eab90a519b21c29a3ba051e39f8e9061fe2981b8bdfcfbed41be2bd8d2190 / 41575540aa069c3e9c96cf03b0e81bb9ce706fe9de3df1d0ce56c48fcad15eae.

