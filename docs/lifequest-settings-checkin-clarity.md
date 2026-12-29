# Settings: clean close, focused check-in clocks

## Reproduction and scope
Loaded the exact combined review build at 320/390/430px as a fictional signed-in account. Home loaded with the real priority task. In Settings, the untouched profile displayed “No unsaved profile changes” alongside the same prominent berry “Save changes” as an edited sheet. The two daily check-in fields repeated a long explanation and timezone note. Also, a malformed returned check-in clock could block saving an unrelated profile edit because form validation examined both clock fields even if untouched. The current SQL schema rejects invalid times; the latter was tested as a deliberately malformed fixture read, not an assertion that production contains such rows.

## Changes
- A clean Settings sheet now has a stable raised purple **Done** footer and closes without a profile save. An edited sheet retains the berry **Save changes** with exactly the previous layout and explicit unsaved/leave review. Pending device-category saves keep the footer guarded; no account, alert, notification or reward mutation is introduced.
- One sage in-app-only guide states the profile timezone, quiet hours/reminder settings, no phone alarm/automatic tasks/day closure, and how to turn off a time. Morning and evening labels now explain their separate purposes without repeated paragraphs.
- Only an intentionally changed morning/evening clock is validated and passed to the existing exact field-CAS save. Unchanged values are never normalized or silently updated; explicitly changed malformed clocks still refuse and reveal the exact section. Existing clock constraints, quiet-hour pair, owner/calendar checks and notification routing are unchanged.

## Evidence
- Before: loaded actual 320/390/430px Home, Profile, Reminders and Daily check-ins. Inspected 390px Home/reminders and 320px profile/check-ins.
- After: actual 320/390/430 browser with real signed-in client and single-purpose fictional loopback fixture. Clean Done made zero writes; editing/reverting changed footer without moving it, explicit invalid clock stayed in review, both clocks saved precisely with owner/zone/original-value filters, reload restored both, explicitly clearing morning alone preserved evening. 44px target and 4.5:1 contrast for guide and clean/dirty footer, no unsolicited reward or task writes. Inspected 320 clean and 390 edited screenshots.
- Synthetic three-width profile peer scenarios include malformed returned clock, independent unrelated profile save, exact invalid change refusal/repair, and complete existing stale-account/peer, error/retry and leave review regressions. Morning and evening review each passed at three widths; nag presentation and saved promise intensity/off/quiet/unconfirmed and prayer receipts passed (19 synthetic + 3 actual browser journeys = 22).
- Core 1265/211, both TypeScript checks, JS/Python syntax and workflow YAML parse pass.
- Auth bundle SHA-256 2fa75489012c54f4354d69d5950e58824352b3690cbf2f57ccd0ae60a479ea0f; synthetic 530c246e7f38c80021dffd21ba71cdea6395655da171f6ef6e9fb4988814768d.
- Hosted actual credential suite is wired into signed-in workflow; installed Settings stage now explicitly verifies clean Done preserves the fictional profile, but native rerun, owner and physical phone acceptance remain pending. No production, main or private preview changed.
