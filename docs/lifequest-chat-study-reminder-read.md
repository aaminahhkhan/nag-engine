# LifeQuest: ask X about a saved study reminder

Scope: issue #7 and acceptance groups 22–26, 37/39–41, 58/62. A user can now ask “Why didn't you remind me about my study session Routing?” or “Will you remind me about study block Routing?” An exact optional exam and day can be supplied: `Check study reminder for Routing | Networks exam | tomorrow`. Study → Quick actions → Check a study reminder fills the composer without sending, scheduling or changing permissions.

## Baseline and new behavior

Parent `bd2d5693d38e075cc1527620cc74c152589b73cf` (tree `890ee70076322d5177b8773258e9db5b4791b86f`). At 320, 390 and 430px, a real fictional account authored a card, two named study reminders, a marked-studied block, an untimed block and a clock-only block in the ordinary Cards interface. On the preceding credential build the explicit study question incorrectly fell through to the task reminder reader (“couldn’t find that exact task”). No study diagnosis was offered, and no saved bytes changed.

- The new core reader uses exact topic/exam/day identity, bounded today–365-day scope, the real saved study record and `computeStudyReminderPlan`; it does not reinterpret a task, private medication request, archived plan, or reminder-creation command. Duplicates require explicit choice, five per page. No guess based on chat context.
- Owner, active day, valid IANA timezone, loaded Cards bytes, profile settings and device-alert category are verified; fresh read-only Cards verification precedes results and rechecks after selection. Another tab’s saved change invalidates the review. Invalid or repeated explicit clocks fail closed; legacy reminder-only repeated clock follows the existing earlier-instant scheduler. No stored study data, alarm, progress, Trust or Coins is changed.
- Study clock without opt-in, untimed, completed, elapsed, current quiet hours, account reminders off, local Study category paused/unverified, and a current planned alarm have different wording. Actual installed permission/channel/timing is read separately without asking for permission. Browser explicitly cannot deliver. A saved plan is never proof of registration or past delivery.
- The panel has focused primary action, clear checked state, 44px controls, keyboard radio-group selection (arrow keys, Home/End, Space/Enter, roving tab stop and actual focus movement), explicit close and the existing reminder settings route (no automatic save); another message cannot silently accept a duplicate. The explicit query is kept out of saved chat drafts and submitted history contains only a generic label.

## Actual phone-width evidence

The screenshots are from the ordinary credential build with fictional data, not mockups:
- [390px preceding build](evidence/study-reminder-read/baseline-390.png)
- [320px current reminder switched off](evidence/study-reminder-read/off-320.png)
- [390px Cards-only quiet-hour diagnosis](evidence/study-reminder-read/quiet-390.png)
- [430px explicit duplicate chooser](evidence/study-reminder-read/duplicates-430.png)
- [430px sixth real match selected on page two](evidence/study-reminder-read/page-two-430.png)
- [390px refusal after peer storage change](evidence/study-reminder-read/stale-390.png)

All three widths' final new credential journeys passed. They create real local Cards/Study sessions via the usual UI, refuse generic yes, distinguish exact duplicates (including ArrowRight/Left, Home/End, Enter and actual DOM focus at 430), completed/untimed/clock-only, prior-day/unmatched/private questions, and verify untouched card bytes plus no automatic remote writes. 390 changes account and quiet hours only through the ordinary Settings action, checks the exact patch body, verifies planned/quiet/paused outcomes, and refuses the stale peer-edited block. 430 signs into a separate account and refuses access to the previous owner’s study topic. 320 uses the smallest phone view. A final strengthened 430 repeat created six matching saved sessions and verified five-row paging, selected match 6, disabled forward pagination on the last page, back navigation and exact first-row re-selection before diagnosis. The first 390 exploratory settings attempt encountered the fixture's intentional Settings allowlist, not a successful save; the final manifest enables the existing exact guarded Settings contract and the complete final run passes. No fixture permission was broadened.

## Verification and remaining acceptance

Final v3 source: 15 distinct phone-width browser journeys passed (12 actual credentials: study-reminder diagnosis, existing task-reminder diagnosis, project archive/restore, chapter-practice evidence; 3 synthetic Quick actions). The strengthened 430 rerun passed on the same exact v3 source (not counted twice). The preceding baseline was reproduced at all three widths; the aligned intermediate v2 also passed the same 15 browser journeys, not counted again. All 1,640 core tests / 275 files, 49 notification tests / 4 files, 168 Python fixture/phase policy tests, both TypeScript checks, exact append-only credential group 177, browser/native syntax, and diff checks passed. Final synthetic web, signed-in web and Android JS/Hermes exports passed. No installed Android run is claimed: the new authored installed smoke checks the real previously booked chapter's no-reminder diagnosis and closes it.

Exact SHA-256 artifacts:
- parent credential bundle: `4028fa7011bb53b852bdad523d5ee12c0d0d34123aea7607b17f65bc2e9b3ddf`
- final credential bundle: `0d6a541c467cc7b4ea71f57bee79d17c034f3823e16dda1b659d577140cb21d4`
- final synthetic bundle: `75647ed19c7bbc8953e949959df1b3f3c73e1d73dbfce85bded65b73ac248f8e`
- final Android Hermes: `af3a3155b4d2aad1b9b908eaa78dbb489d9c8339852e40c44eed4ffcba40e518`
- credential manifest: `28b1869b07fbda4718fc65b6ce519eea4a426973e13158b92bffd6a3c88866b2`

Local evidence logs: `../lq-study-reminder-chat/` (`baseline-*.log`, `final-*BrowserSmoke-*.log`,  `strong-final-430.log`, `synthetic-v3-quick.log`, `core-final.log`, `notification.log`, `python-final.log`, `mobile-ts-a11y.log`, export logs). The earlier hosted `bd2d5693` runs were queued as checked at 08:04 PKT. Hosted exact head, physical Android delivery, real owner acceptance, full 62-group release and private preview remain pending. No room art/state changed.
