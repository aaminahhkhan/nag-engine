# Fresh-account sign-out and real card sorting

30 December 2026 · review/integrated-room-reliability

## Observed installed failures

- Signed-in Android 52763227007, chapter-revision job 163321045020, artifact 18250050347: authored chapter recall and exact saved revision both passed. On sign-out the real receipt read "You are signed out." but the form still said "Create account"; the next ordinary Sign in action did not exist. Exact prior review browser bundle independently reproduced this after a real fictional signup, onboarding and immediate sign-out without reload (390px).
- The same run's learning-recall job 163321045116, artifact 18250310773, had exactly one saved card (Cedar roadmap) after real save and restart. The screenshot shows the deliberately compact single-card layout without a sort button, so the old test could not exercise sorting. This is a scenario setup error, not a missing product control; the current UI is intentionally uncluttered when sorting cannot change anything.
- Both failures repeated on the following 8c0388de build. The previously separate Journal issue **passed** on that build, personal-history job 163330071583, artifact 18252655475: actual native capture shows 18 December selected within 17–23 December, exact history and tab return. No further Journal change is needed for that observed failure.

## Changes

- Accepting a newly authenticated owner resets the signed-out form mode to sign-in, closes the recovery form and still clears/masks the old password. The ordinary account/session binding, server calls and auth error handling are unchanged. Explicit signup and email confirmation while no session exists remain unchanged.
- The installed learning scenario now creates an actual second card with a distinct deadline and name through the ordinary form; existing sort radio checks, search by authored step, cold reload and every subsequent learning/recall/zero-reward check remain. No fixture shortcut, skipped assertion or sort-for-one visual regression.
- The genuine credential browser suite now explicitly signs out directly after signup/onboarding before any reload, checks the actual Sign in route, empty password and exact subsequent token request, then continues the original task and cross-owner journey. The learning-target suite additionally verifies singleton controls are absent, actual two-card deadline vs name ordering differs, then continues all existing roadmap checks.

Native candidate rerun and real owner/deployed authentication remain separate. No production records, paid model use or other repository changes.

## Exact candidate verification

Parent ea74cf686639c8796a40d1318968042e24e001ff, including prior study-credit and room-plane QA work. Browser credential export SHA-256 82b7321f4419a09e530989c4f2cd7e6cf0a199c5d7c43a62193093d93ac8bda6; Android Hermes bundle ea63053ca0f1a2401a56570b66ce8ff27314ec661f005f67ad5c57744192f26e. All three widths (320, 390, 430) passed the complete genuine credential and learning-target scenarios; repeated independent learning runs also passed all three widths. Actual fresh-sign-out and two-authored-card screenshots inspected. 1,453 core tests in 249 files, 41 notification tests, 141 Python tests, both TypeScript checks, JavaScript/Python syntax and git diff checks passed. All 110 credential groups retained. No app run on physical owner device claimed; native candidate learning/chapter and release acceptance pending.

Previous cabe4de1 final credential study and archive all 320/390/430 passed, Hermes bundle 63d16d168391910e71832091aa4568aa16c7220ee92489d84fac69758aa6c784. Hosted integration and ledger passed. Prior 8c0388de actual native Journal and care, learning, planning-review, chat-tools and account phases passed on the inspected run.
