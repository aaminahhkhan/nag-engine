# Reviewed syllabus capture in X chat

LifeQuest can now take the user's own subjects, chapter names and estimates in chat, without a paid model, and update the existing exam card rather than creating detached tasks. Examples:
- Add chapters to January exam: Testing / Regression / 30 min; Maths / Arrays
- For January exam, I need to study Testing: Regression (30 min); Maths: Arrays for 45 minutes
- Add chapters: Testing: Regression; Maths: Arrays

Use semicolons to separate chapters. A missing estimate remains blank; the user must enter one. In the review they choose the exact active exam (matching name only, duplicate-name candidates show deadline and count), select or remove rows, edit subject/topic, set estimated minutes and change the visible default difficulty. The save is explicit; "yes" never saves. It creates no Agenda blocks, notifications, task completion, XP, Coins or trust change. The existing syllabus planner is the next deliberate step.

The write is atomic in the existing private account-local project card store. A unique immutable batch receipt is saved alongside all chapter IDs and original input rows on the chosen card. A failed local recovery-copy write prevents the project mutation; a lost response after a durable write or a cleanup failure retries the same exact receipt after restart, including if the user later renamed or removed a chapter. Changed target, conflicting chapter identity, duplicate/colliding ID or invalid batch prevents any partial append. Direct chapter editing now also rejects new or renamed duplicates without destroying historical duplicates already stored. The same owner-scoped recovery key is included in private export and account deletion; different accounts cannot view each other's recovery.

X also answers “What chapters are left for Other exam?” and “Show my syllabus for Other exam” with actual saved chapter statuses, linked credited study minutes and remaining unplanned estimates. Ambiguous/missing exam names do not get guessed. The resulting card link opens the exact exam, even when two exams share the same title. This is factual local planning (not an automatic assessment of mastery).

## Verification
- 494 core tests, both TypeScript checks and Expo export.
- Actual synthetic signed-in Android-sized Chromium 320/390/430px: natural multi-chapter capture, missing estimate, duplicate exam explicit selection, editable rows, failed recovery write, durable commit followed by lost response, cleanup failure and exact reload retry, duplicate rejection/selection and read-only recap. Exact target navigation, no canonical task/reward mutation, another owner cannot access it. Narrow panel now uses wrapped, full-width exam choices; a DOM-bounds assertion verifies controls inside the panel and real rendered screenshot was inspected.
- Existing chat task batch 320/390/430 regression, account deletion 320/390/430 with owner-specific recovery draft, and actual account archive download 320/390/430 with exact damaged recovery bytes included/excluded by owner passed.
- Drafts are local-only until confirmation; the stored exact recovery survives reload. Actual hosted CI and physical native/owner acceptance, unrestricted natural-language date parsing and multi-device project sync remain open. Nothing is published to production.
