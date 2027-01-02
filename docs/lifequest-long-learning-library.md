# Long learning paths: find the next step without a wall of controls

31 Dec 2026, exact preceding review source `f0348c7b98ddf207f67fefe590caae24a8bb2818`. Scope: actual project Plan → Learning path, not a new project/card store or a reduced version of the learning workflow.

## Real preceding behavior

A fictional credential owner created a project **QA Kotlin course** and authored two batches of eight distinct steps through the actual roadmap editor (eight independent, eight chained; 9 ready and 7 waiting). The original app mounted all 16 detailed action cards, with no search or status filter. Finding a late waiting milestone meant scrolling several thousand pixels. The data model accepts up to 150 steps, so the original list was also unbounded up to that limit.

| Phone | Before: full learning panel | Before: first to last step | After: initial six ready rows | After: exact one-result library |
|---|---:|---:|---:|---:|
| 320 × 700 | 4546px | 3875px | 2022px | 525px |
| 390 × 844 | 3618px | 3065px | 1653px | 471px |
| 430 × 900 | 3599px | 3065px | 1653px | 471px |

Actual browser captures, not mockups: [320 before](evidence/learning-path-library/before-320.png) / [after](evidence/learning-path-library/after-320.png) / [exact result](evidence/learning-path-library/search-320.png); [390 before](evidence/learning-path-library/before-390.png) / [after](evidence/learning-path-library/after-390.png) / [exact result](evidence/learning-path-library/search-390.png); [430 before](evidence/learning-path-library/before-430.png) / [after](evidence/learning-path-library/after-430.png) / [exact result](evidence/learning-path-library/search-430.png). Initial candidate inspection showed a long explanatory strip and wrapped pager; final design moved the add disclosure into the search heading, compacted the pager, used a semantic green saved confirmation and articulated the selected state.

## Functionality and safety

- A path longer than eight steps now defaults to a six-row Ready page. Ready, Waiting, Checked and All counts reflect the entire actual saved prerequisite graph. Search matches title, step type or explicit target date under the chosen filter. Pagination is bounded, accessible and keyboard-navigable. Clear search by editing its field. No status or completion is inferred from visibility. The ordinary compact small-path view stays unchanged.
- Add single or several steps is still available through a compact disclosure. Large editors show a separately paged/searchable prerequisite chooser (eight per page) with exact selected names/count retained across pages and search. Removing the editing step from candidate rows never changes the saved dependency graph. The normal parser, explicit save, exact owner/calendar/revision guards, dependency validation and duplicate refusal remain authoritative. [Two selected prerequisites across pages](evidence/learning-path-library/prerequisites-320.png).
- Pending completion confirmation locks search/filter/page; cancel leaves the exact bytes intact. Only an explicit confirmed completion changes its original row. A dependent step becomes ready only after the required step is checked; undo restores the graph. No auto-scheduled work, rewards, phone alerts, marks, plan writes or external service calls.
- An exact X/Agenda selected step is pinned above the library and excluded from the paged results, even if the search matches it. No duplicate control or hidden state. [Exact X selected waiting milestone](evidence/learning-path-library/selected-target-430.png).
- Core pure tests prove all 150 bounded records remain reachable without duplicate IDs or mutation; full-graph membership remains correct despite filters, search and direct-selected exclusion. Existing direct plan/task routes, source/stale/dependency/peer guards, and separate focus evidence remain unchanged. The installed native learning phase now grows the existing real course to nine steps, tests exact late search and waiting prerequisite, and captures actual UI; installed execution remains pending.

## Exact validation

Preceding credential export SHA-256 `44d2bab96b8728ef0bdb998ab5a22120649005b52e37f894f38a15202821d373`.

Final builds: credential web `bc85c61acfdad3103082fe6e32f0e749c9af922ee277628d34f8e3c6d9f31a68`; synthetic web `0a43aef8c466cff78e0eeaaaf7ad3625961402df7f491f471cebf27c813fee5d`; Android Hermes `3707122a11bf9266bc129aa5c26bb4c0d67014a452ec94c86fd31f6807205605`.

**24 distinct final browser journeys passed**: 15 genuine credential (new long library, dated learning targets including 430 actual midnight, exact roadmap target review, exact selected learning Agenda task, learning status), nine synthetic signed-in (learning path, roadmap editor and project learning focus). All at 320/390/430px. New real test checks six mounted rows, reduced panel size, exact one-result size, 44px tab/page targets, keyboard/reduced motion, no-match/filter/last page, cancel/confirm, complete/undo and newly ready dependency, prerequisite identity across search/page, exact saved target after cold reload, no duplicate selected row and second owner/no unexpected writes. Candidate and repeated probes are not counted. Core 1571/266, mobile 49/4, Python 165, both TypeScript, JS/Python syntax and diff checks passed. Credential manifest adds only group 151, prior 150 unchanged; SHA-256 `749d8361af63eaf4e7e3688f5328deb7b1909b65515c681e74c860b52da10072`.

Hosted check at start: 9a7577d older phase 0 still failed in the already-repaired protected-time test; other seven passed, aggregate queued. 72c5807c and 4f9ba6ff integration core and signed-in-build succeeded, corresponding signed-in phases queued; exact f0348c7b and two preceding newer runs queued. No new non-room hosted failure available. All 62 groups remain open for deployed backend, physical owner/device and full release acceptance. Main, private preview, production and other repositories untouched.
