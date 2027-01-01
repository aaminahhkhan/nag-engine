# Review personal roadmap targets before tightening a project deadline

Scope: acceptance groups 20–24, 39, 61–62; issue #7 items 36, 38, 40–41, 44, 60–62. This is a repair to the existing project card and X date-review routes, not a new calendar, store, scheduling engine or automatic task generator.

## Reproduction and actual visual evidence

On the preceding product build (first 102033a2, then exact aligned 30381e7), a fictional signed-in owner created the Cedar teaching handbook project with a 10 January 2027 deadline and five chained roadmap steps: one completed, one unaffected dated target, two open affected targets (27 December and 2 January), and one undated goal. At 320, 390 and 430px, both the ordinary editor and X date review allowed a new 25 December deadline without showing the two affected targets before saving; the flags appeared only on reopening the existing path. The personal dates were not automatically changed, but the user could not make an informed decision in the deadline review.

Same-source actual phone screenshots before and after:

- [Ordinary before (390)](evidence/roadmap-deadline/ordinary-before-save-390.png), [X before (390)](evidence/roadmap-deadline/chat-before-save-390.png).
- Focused review at [320](evidence/roadmap-deadline/ordinary-review-320.png), [390](evidence/roadmap-deadline/ordinary-review-390.png), [430](evidence/roadmap-deadline/ordinary-review-430.png).
- [Explicit keep confirmation (320)](evidence/roadmap-deadline/ordinary-keep-confirm-320.png), [prerequisite refusal (320)](evidence/roadmap-deadline/prerequisite-refusal-320.png), [past deadline: keep only (360)](evidence/roadmap-deadline/past-only-keep-360.png).
- [X two explicit moves (390)](evidence/roadmap-deadline/chat-move-review-390.png), [exact reopened path (390)](evidence/roadmap-deadline/chat-moved-source-390.png), [independent-tab stale refusal (430)](evidence/roadmap-deadline/peer-refusal-430.png).

## Product behavior

Adding or tightening a project deadline now shows the count of real open personal targets beyond it, before any write. One focused, paged review shows actual saved date, step type, recorded estimate and prerequisite identity, including an already-displaced target if the deadline is tightened again. Each affected target needs an explicit Keep date or Move date; Keep all is an explicit choice, not a default. A moved target starts blank, may explicitly use the new project deadline or a valid date from today through that deadline; a past deadline permits only keeping the personal dates. A moved incomplete prerequisite edge cannot be inverted. Legacy unchanged edges are not silently rewritten. Completed/undated/unaffected goals stay untouched. Cancel does not save, and other proposed ordinary card edits are disclosed before confirmation. The review uses separate blue selected states, readable contrast, and the existing berry primary action with a 48px minimum height. It reopens the exact saved Plan after success, rather than a collapsed row or unrelated overview.

The shared pure candidate and existing owner-scoped card writer verify the exact card, original ordinary draft or X seed, owner, profile day/time zone and current review. The atomic result updates only the explicitly reviewed targets and accepted editor fields. A stale independent-tab edit cannot be overwritten; the user can cancel and start an exact fresh review. Invalid paths/dates/choices, foreign owners and incomplete prerequisite inversions fail closed. Existing exam study-move review, later/same/unset project date routes and optional check-ins remain distinct. No new appointment, task, clock, alert, completion, Trust/XP/Coins, model request or network business write.

## Verification

- Baseline: three 320/390/430 genuine-credential reproductions on the exact aligned preceding bundle. Intermediate review found that after a successful save the correct Plan was collapsed; it now opens directly. Initial confirm control was small; final control has the 48px minimum. Final 320/360/390/430 ordinary and X credential tests use actual authored path, keep/cancel, explicit mixed/all moves, impossible elapsed/malformed date, prerequisite order, ordinary unrelated field disclosure, past-only keep, exact cold source, stale real second tab and independent owner. Browser touch checks are on the actual rendered controls, not mockups.
- All 25 distinct final phone-browser journeys passed (13 actual credentials, 12 synthetic signed-in). Existing signed-in DeadlineMoveLoad, RoadmapCalendar, TodayRoadmap at 320/390/430; existing synthetic ChatProjectDeadline, ChatExamDeadline, DeadlineReview, LearningPath at 320/390/430. The first DeadlineReview invocation omitted its required signed-in flag and could not enter the fixture (sign-in page); its exact unchanged signed-in rerun passed all three. No browser product failure is claimed for that invocation.
- Core: 1,667 tests / 282 files, including four new pure tests. Notification tests: 50 / 4. Native Python harness: 171. Both TypeScript checks, browser manifest 186 groups with original 185 byte-value-equivalent in order, syntax and Git whitespace checks. Native actual ordinary Keep → restore → X Move draft → cancel scenario authored; not an installed-device pass.
- Exact credential web bundle SHA-256: `de92cb32461fcf1a74a7b65b1ac568153b12049bf013af824bb755d03bfcbfdd`.
- Exact synthetic web bundle SHA-256: `10d991e4ff1a1d118296b36aff45cce0ced125399e2b702b076406e67c3bc297`.
- Exact Android export bytecode SHA-256: `8064f3cae9e9112c2d00a73006e001603188fe912a31f08a4049d258f0f61bc0`. Export only; actual native CI still pending.

All 62 whole-release acceptance gates remain open until the required installed/physical-owner/hosted evidence is complete. Review branch only; no Room source, main, private preview, production, schema or other repository changes.
