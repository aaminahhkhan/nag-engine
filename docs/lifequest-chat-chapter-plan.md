# LifeQuest: study selected chapters from X Chat

Canonical parent: `1a4df83d068fedb4534f5b3c25c710115488619d` on `review/integrated-room-reliability`, PR #22. Scope: whole-life planning contract and #7 items 35, 38, 40–44, 60–62. No production, main, private preview, external provider or other repository changes.

## Working ordinary route

- In X Chat, ask **Study chapters 3–5 in Algorithms for exam Midterm** (using the exact saved exam and subject names). The range is based on actual authored Chapter 3, Chapter 4, Chapter 5 titles, not array order. Numbered titles may have an explicit colon/dash subtitle. A single number is also supported.
- For exact nonnumbered saved chapter names use **Study chapters "Sorting", "Graphs" for exam Midterm | Algorithms**. The exact card/subject/names must be available; no fuzzy matching or partial success.
- A bare range, missing/duplicate number, reviewed/no remaining chapter, unavailable card, unknown subject or missing usable deadline does not schedule anything. X asks for the saved context or directs the user to Cards. No chapter names, estimates, dates, clocks or duration invented.
- Successful lookup opens the same existing ordinary Cards → Plan → syllabus planner, with chosen chapters already selected in a focused compact initial viewport. All three actual phone widths show both selected names before scrolling. The user chooses weekdays, daily available minutes and horizon, reviews the draft and explicitly saves. Existing study from all exams reserves time. Date-only blocks do not create alarms, rewards or completed study.
- Seed is transient and exact (owner, profile day/zone, original card and selected authored chapter snapshots); current card storage is checked before navigation. Stale peer changes refuse the guarded write, including a real competing local storage edit. Closing/discarding the X draft leaves saved bytes unchanged and does not resurrect the selected range. Explicitly reopening the ordinary planner after close gives its ordinary all-subject starting scope. User can still choose chapters using the same selector.
- Private command text stays out of retained composer drafts and general chat text (generic private review label). No local or external AI call for these direct commands. Normal planner, normal Cards, no paid API, no new persistence key or scheduler.

## Exact test evidence

Final product exports:

- genuine credential browser: `index-5f72fc0869193bbe431b0fb1398b5dec.js` SHA256 `a83b0667845cfeea9996ba6b29a515cca533c067a3ee7fd910c90e4cd382645f`
- synthetic browser: `index-6cbc97d740a120822c229702167f7390.js` SHA256 `adc2d305d427a97ee25c280139725c0b48d8a6d1caf9492c8f5e59561630c0f5`
- Android Hermes export: `index-bc466b163d19829805b3b9cc53d71fc7.hbc` SHA256 `9ea00af7940114d7aa124548a7c3bd06d95dd249e9783cea65951a27a8a3db98` (not an installed APK result).
- credential manifest 173 groups, prior 172 structurally unchanged, SHA256 `b47faacd76e27a67f390c9326edf18f941c3f09a214ee1f0469fe93500f45fee`.

Actual signed-in fictional HTTP fixture, 320/390/430px:
1. New `signedInChatChapterPlanBrowserSmoke.cjs`: author two real exam cards and ten chapters (including repeated subject-separated Coverage and explicit numbered Algorithms chapters); another exam has an independently saved 20-minute block. Bare/missing range refusal, exact Chat numeric selection, no writes, close/discard/reopen reset, exact named selection, reviewed 60-minute/day capacity, 390 stale peer refusal and fresh 45-minute estimate. Draft confirmed only by Save; only Testing Coverage/Regression scheduled (70 minutes, 75 after peer edit), existing other exam unchanged, cold actual Agenda pending rows, no completion/alerts/XP/Coins/network beyond fixture, stable other owner refusal.
2. Existing chosen multi-subject chapters and ordinary subject planner each pass all three widths unchanged.
3. Synthetic ordinary exam and X syllabus authoring tests each pass all three widths, including original duplicate, recovery, review and owner assertions.

15 distinct final browser journeys (9 credential, 6 synthetic); 1625 core tests / 272 files; 49 notification tests / 4 files; 168 Python checks; both TypeScript checks; JS/Python syntax/diff, append-only credential plan and all three product exports PASS. Installed native named revision scenario now includes exact quoted chapter handoff, bare-range clarification and draft discard; not executed on installed device yet. Physical owner acceptance and real backend remain pending; all 62 whole-release groups remain open.

Actual screenshots inspected: final `v2-signedInChatChapterPlanBrowserSmoke/{range,review,agenda}-{320,390,430}.png`. Exploratory initial 320px range view clipped the intended selected names; reduced the seeded route hero and recessed secondary actions, shortened scope copy, sorted initial numeric chapter labels in caller order, kept secondary Close, and moved the exact selection above the fold. Final browser asserts selected first and last name geometry in initial viewport. Prior ordinary planner is still the only scheduler. Early exploratory test waits used the Home account heading after cold Cards restoration and the visible label Agenda instead of accessible Open Agenda; corrected to actual settled Cards route and exact control. Other-owner tests now explicitly wait until the new owner's empty Cards library is ready.

Artifacts are synthetic/local QA only, not owner preview. Browser and native installed evidence are kept distinct.

Exact preceding authenticated baseline was independently re-exported from the five original product source files (verified byte-for-byte before the final source was restored). The bundle SHA256 `688089a7dacd01b4ddcac20987fd6985aed4814abb06706d5ff31065195e1ae8` matches parent checkpoint evidence. Same real authoring setup and exact range at 320/390/430: X's actual response was “I didn’t quite get that. Are you telling me about something, or asking me to change your plan?” No selected planner opened and saved card bytes were unchanged. Actual `baseline-shots/before-{320,390,430}.png`; 390 inspected.
