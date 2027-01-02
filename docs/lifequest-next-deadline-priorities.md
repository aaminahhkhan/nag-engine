# X compares saved exam and project dates and priorities

Acceptance groups 15, 20, 21, 36, 39 and 62; issue #7 items 33, 35, 38, 41, 43, 60–62. This is one focused, read-only feature slice, not a complete release.

## Exact ordinary-app reproduction

The predecessor `11e8bd41471ca2451e2c4cd002fcccf7f24001d7` credential-web artifact SHA-256 `5e6e59f1a3c80f00bba867e200096efdd8420ee6489f1101445943a57481c4bb` was exercised through real fictional credential sign-in at 320×640, 390×844 and 430×900. Six cards were authored through Chat's real reviewed save, with two exams sharing 25 December, a past exam date edited in Cards, an undated exam, a later exam explicitly marked important and a project before the exams. One tied exam's next step was added using its existing editor.

Three defects were reproduced on all three phone widths:

| Ordinary X question | Actual old answer |
|---|---|
| What is my next exam? | Named only Cedar Database despite Cedar Networks sharing the same date. Both were saved active exams. [320](evidence/deadline-focus/before-single-320.png), [390](evidence/deadline-focus/before-single-390.png), [430](evidence/deadline-focus/before-single-430.png) |
| How many days until my next exam? | Treated “next” as a literal card title and returned “No card matches that exact saved name.” [320](evidence/deadline-focus/before-countdown-320.png), [390](evidence/deadline-focus/before-countdown-390.png), [430](evidence/deadline-focus/before-countdown-430.png) |
| Which exam should I focus on first? | Generic clarification, despite actual saved exam dates. [320](evidence/deadline-focus/before-focus-320.png), [390](evidence/deadline-focus/before-focus-390.png), [430](evidence/deadline-focus/before-focus-430.png) |

The old fallback also chose a single cached card without going through the verified whole-owner card read used by the exact named-date route.

## Corrected flow

The normal chat accepts explicit next exam/project/deadline/date-countdown wording and explicit type-scoped priority comparison, while keeping arbitrary general availability prompts, named dates, and edit/complete commands in their existing distinct routes. “Compare card priorities” is discoverable in X's existing searchable Quick actions.

X verifies the exact current owner, complete card snapshot, profile day and timezone before producing the result. It cannot select an arbitrary tied card, fabricate an exam date, infer readiness or available time, or mark a past date as missed work. The three separate views in a focused ordinary app screen are:

- **Next date:** every active exam/project sharing the earliest saved date (including today), not an arbitrary first card. Exact profile-calendar countdown and the user's own saved next step where present.
- **Date review:** past dates and undated/invalid dates. Archived and completed cards stay out of the active obligations; a passed date is not evidence the task was missed.
- **Important:** the user's explicitly marked important cards, separate from date ordering. A later important card does not silently replace an earlier saved date. No inferred priority/grade/confidence.

The fixed home-style Chat/back header and compact semantic sky/gold/sage tab strip stay visible while scrolling the actual results. Four records per page, fixed paging when needed, exact card selection, no long scroll into unrelated conversation. The title, date block, and single Open card action are visually distinct; no duplicate route or new mutable plan. Arrow/Home/End navigation and explicit selected-state semantics are provided on web, with native selected state and actual hardware Back behavior authored.

On opening a card the existing exact owner/card re-verification must pass. A changed same-owner storage record, changed profile day/zone, or unavailable complete snapshot refuses the old result; no automatic reload, change, move, reminder, focus timer, AI use, Trust/XP/Coins, new schema or reward policy. Returning from an explicit open uses the existing Card/Chat route.

## Intermediate accessibility and visual defects

At 320 and 390 the first focused candidate visually switched the selected tab and showed its exact correct rows, yet the web tab omitted `aria-selected` (actual browser assertion received null rather than true). The corrected candidate adds explicit selected semantics and roving keyboard tab control; the test requires the actual accessibility attribute, not just border colour. [Actual intermediate 320 screen](evidence/deadline-focus/intermediate-tab-selected-320.png). The first type check also caught the new ScrollView ref using the component rather than instance type; only its type annotation was corrected (a repeat credential export was byte-identical). The second candidate revealed the fixed dense-list pager had dark text on a dark button even though page navigation worked ([actual 430 intermediate](evidence/deadline-focus/intermediate-pager-contrast-430.png)). The final pager uses sky action and muted disabled treatments, with measured actual enabled contrast 7.13:1 and disabled contrast 6.77:1 on both pages, not just a colour assertion.

## Exact final evidence and acceptance

| Final user journey | Running-app evidence |
|---|---|
| Short phone, all same-date ties and permanent header/filters | [320 initial](evidence/deadline-focus/next-exam-320.png) · [320 scrolled](evidence/deadline-focus/fixed-navigation-320.png) |
| Natural priority question, not a readiness guess | [320](evidence/deadline-focus/priority-320.png) · [430](evidence/deadline-focus/priority-430.png) |
| Past vs undated, separately marked important | [390 date review](evidence/deadline-focus/date-review-390.png) · [390 important](evidence/deadline-focus/important-390.png) |
| Actual same-owner peer edit, stale titles/actions gone, new today date after reload | [390 refusal](evidence/deadline-focus/stale-390.png) · [390 new date](evidence/deadline-focus/due-today-390.png) |
| Actual fixture and browser clock advanced through profile UTC midnight, browser timezone Asia/Karachi | [360 refusal](evidence/deadline-focus/midnight-refused-360.png) · [360 re-asked exact same dates with one day left](evidence/deadline-focus/midnight-reasked-360.png) |
| Reduced-motion phone, actual accessible arrow/Home/End keys, Escape, second owner empty | [430](evidence/deadline-focus/next-exam-430.png) · [empty other account](evidence/deadline-focus/empty-owner-430.png) |
| Actual seven saved exams sharing earliest date, four + three record pages, exact page-two card open, completed earlier exam excluded, legible fixed pager | [430 page one](evidence/deadline-focus/tie-page-one-430.png) · [430 page two](evidence/deadline-focus/tie-page-two-430.png) |

Four exact-final genuine fictional credential browser journeys (320×640, 360×780, 390×844, 430×900) passed. The ordinary route reads the real saved library and leaves it unchanged; 390 modifies only the fictional same-owner local snapshot through a peer storage event to test refusal, 430 authors six additional actual cards and confirms one earlier card complete through the existing UI before reading seven ties. No backend mutations, fabricated progress, external requests, browser errors, or horizontal overflow. Actual 44px tab hit targets, fixed short-phone header, three distinct views, keyboard arrow/Home/End selected state and Escape, exact card readback, cold reload and independent empty owner were verified. 360 uses the fixture's exact frozen-clock control and a matching browser advance, no account mutation.

Two additional exact-final genuine credential regressions passed (named deadline at 390 and existing date review at 320), six exact final genuine-credential journeys. Nine additional exact-final synthetic browser journeys passed: Quick Tools 320/390/430, Project Brief 320/390/430, and the existing signed-in deadline-and-study-move review 320/390/430. **15 distinct exact-final browser journeys passed.** The preceding second candidate separately passed all four primary widths, all six three-width named/deadline-review credential regressions and six synthetic Quick Tools and Project Brief journeys; those intermediate results are not counted as final. Its separate offline deadline-review invocation on a signed-in-only synthetic export stopped at sign-in because the offline fixture was not enabled; that invocation is not a product pass or a demonstrated product regression. The final advertised `LIFEQUEST_QA_SIGNED_IN=1` variant passed all three widths. The independent exact-final synthetic exports matched byte-for-byte.

Core 1,713 tests / 290 files (five new core cases), notifications 50/4, full Python 174, additional final manifest plan 9/9, both TypeScript checks, JS/Python syntax and diff passed. Credential manifest 202→203 append-only, four existing shards preserved, new primary group includes actual UTC rollover at 360. Existing Study action test retains the full previous 51 actions and adds exactly one new action, under Cards, with non-sending search; total 52.

Exact final credential web SHA-256 `dbe8edce94373ce6a87a3e66b14f69f50de474fae31b938fa849d45cbda73b58`, isolated signed-in Android Hermes `6ca111664d50ea855435b3bb67a55a30f87ba037827caca2f641992f9cf79bf3`, synthetic web `2927de68f884043d8b763a370668f3b86a82d2508fa035d9d3a7ed34fc3f0349`; manifest SHA-256 `fa37bc79164dcfb92a83c9c56f8e21509087214a834a85b00df42d0812b391c9`.

Installed Android planning-review phase is extended with actual authored tied exams, focused viewport/composer dismissal check, date-review tab, hardware Back, and exact second-card handoff; authored/exported only. No installed Android or owner/release acceptance is asserted merely from an export; all 62 full gates remain open. Main, private preview, production, Room source and other repositories remain unchanged.
