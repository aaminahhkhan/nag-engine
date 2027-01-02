# X chat: explain a saved in-app nudge

## Reproduced gap

The preceding exact credential build at `846959abbe2e1852875f807b4c237e314788d823` (tree `64d33b96fa6bd47a60031cb66a7c0d2f4b52fcb3`) was tested through ordinary sign-in, enabling X reminders in Settings and two real Home poke interactions. Each produced a real client-posted `nag_shown` receipt. At 320, 390 and 430 px the natural question “Why did you nag me?” returned the generic conversational fallback, without reading receipts or explaining the recorded rule. The preceding build hash is `37867ea870585cfc4ccf1c261b1ff0743e8b1b1cbef7d5c03b7da0aa75fcd3d8`.

## New behavior and correctness

“Why did you nag me?” or “Explain my recent X nudges” opens a private read-only review of today's recently saved in-app messages. Quick actions → Check-ins → Explain recent X nudges offers the same route. A single verified receipt has a direct factual explanation; multiple messages require explicit selection, with newest saved time, surface and count of actual **saved** beats. Generic yes cannot select a message. “Why did X say that?” or a named ambiguous nudge asks for clarification; generic normal chat and named saved phone/study reminder diagnosis remain separate. Date and profile timezone remain visible. An empty or unavailable read never invents an explanation. Refresh and Close are explicit; no background call or separate history is added.

The authenticated client checks exact owner, current profile-day/valid zone and current Chat route before and after the bounded read. It reads only projected `nag_shown` receipt fields from the existing owner-RLS events table (61 rows, bounded date/time, sorted newest first; exact profile-day filter and display maximum six sequences). It never requests the private target fields or raw saved dialogue. Receipts must have valid identity, timing and compatible sequence metadata; duplicate, corrupt, foreign and inconsistent records are refused. Actual saved beats share a sequence identity; no missing/cancelled beat is recreated. The latest recorded timestamp is displayed, ties are not proof of order, and a full bound is explicitly labeled incomplete. Older/unknown/private rule categories have neutral descriptions. Explanations describe the recorded trigger, not the user's feelings, effort, attendance or whether a task was actually done. An in-app receipt does not establish that a user saw the message or that a phone notification was delivered. Private named clarification is redacted from saved chat draft/history and blocked from the optional local model route. No new schema, storage, nag, reward, task state, permission prompt, rule calculation or production access is introduced.

## Actual phone-sized evidence

- [Preceding generic fallback at 390px](evidence/nag-receipt-review/baseline-390.png)
- [One actual saved poke at 320px](evidence/nag-receipt-review/single-320.png)
- [Two actual saved messages and explicit choice at 320px](evidence/nag-receipt-review/list-320.png)
- [Exact factual explanation at 390px](evidence/nag-receipt-review/explanation-390.png)
- [Unavailable read refusal at 390px](evidence/nag-receipt-review/unavailable-390.png)
- [Different owner has no confirmed receipt at 430px](evidence/nag-receipt-review/other-owner-430.png)

The fictional authenticated fixture stores the actual app-posted receipt, rather than fabricating a sample message. The new smoke drives ordinary credentials, real Settings opt-in, Home pokes, explicit natural/Quick actions query, exact projected owner read, a single direct explanation, explicit multi-selection and keyboard choice, generic yes refusal, 44px touch targets, no raw dialogue, refresh/reload, unavailable response, malformed foreign row, independent account, and private draft/history redaction. No additional nag or business write occurs. The Settings opt-in is the only deliberate profile mutation in that scenario. Core tests separately cover same-sequence saved-beat fixtures, neutral unknown/legacy/private rule, duplicate/invalid/foreign/time/order rejection and exact profile-day/row limits.

## Verification


- Actual 320/390/430 credential journeys: new receipt review, previous Settings voice preview, ordinary task reminder diagnosis and named study reminder edit. All 12 pass, including the three strengthened exact new journeys after the original three passed.
- Synthetic 320/390/430: Quick actions, private reminder redaction and in-app quiet pause. All nine pass.
- 1,649 core tests (277 files), 49 notification tests (4 files), 168 Python fixture/phase/policy tests, both TypeScript checks, browser/native source and Bash syntax, exact manifest append-only verification and Git diff checks pass. Credential group 179 appends without changing the original 178 groups.
- Exact build artifacts (same app source across initial and strengthened tests):
  - signed-in fixture web JS `ced68356ac924e9615a63e039a88a7a3495f3f6245097ee7fda93597324c9ff5`
  - synthetic web JS `20b0118ca9f20ddb80b5339a18ebfdb2cff4779c9db3e506d0c4c3ab982f55eb`
  - Android Hermes `0fb926ee7fcd593b50113718ff355e9d5d716a3936c51cba5789fb860c2384bb`
  - credential manifest SHA-256 `4ce39dd2c1042de143d682b15b17738d4dc0122e76f93ce3879e3b9d1c7f72b9`

Native F4 actual return-after-break test extends the existing installed credential scenario to review the recorded welcome-back explanation, then close and preserve the original cold duplicate/undo checks. Android export and test source checks passed, but installed verification remains pending; it is not a claim of actual physical-device notification delivery. No full acceptance gate is closed by this change. Existing main, private preview and production are untouched.

The separate real-clock signed-in F4 journey also passed. It uses 16 actual Home pokes to enter the real 30-second cooldown, two exact ordinary Agenda checks separated by at least 125 real seconds, the already-owned passive claim and actual posted welcome-back beat. Chat opens the correct saved rule with the recorded Agenda surface and profile-time display, without re-triggering the claim. The original cold re-check, duplicate refusal, undo, separate account and zero-Coin assertions still pass. [Actual F4 explanation screenshot](evidence/nag-receipt-review/actual-return-receipt.png). This yields **22 distinct final browser journeys** (13 actual credential, nine synthetic); the three exact preceding baseline cases and three intermediate receipt cases are not counted twice. Local logs under `../lq-nag-receipt-review/`: `baseline-*.log`, `final-*.log`, `adjacent-*.log`, `*-v1.log`, `python-final.log`, `export-*.log`.
