# Daily care: real clock, direct access and calendar-bound review

Scope: acceptance groups 17, 19, 39, 62; existing private Daily care storage, no new server writes or reminder rules.

## Why
At 390px on review head 42f4e8c, the actual browser stayed open across a minute change (16:00:50 to 16:01:05, profile Asia/Karachi). Tapping Record water still prefilled 16:00 from the last app tick. Help also advertised water/sleep inside a link that opened medication reminders only.

## Behavior
- Take the real clock when Record water or sleep is opened, and actual current time when saving. It is a suggestion only: the date, time and measured amount are still explicitly editable.
- Manual reviews freeze the owner, profile day and zone shown on opening, and pin the original entry zone when editing an already saved record. The exact account-store write guard runs again when a queued save acquires its lock. A stale or unverified calendar cannot silently reinterpret the record.
- At midnight, retain the typed dates/time/amount and require an explicit fresh same-zone review. A profile-zone change requires closing and reopening; editing an existing record retains its original zone and time. Do not auto-move dates, infer health goals, or create rewards, medication alerts, tasks, or network writes.
- Help opens the actual private Water & sleep log directly, with Help return. Medication/supplement reminders remain a separate action.

## Evidence
The browser fixtures use fictional accounts, no production credentials.
- Baseline actual 390 reproduction: cached clock remained 16:00; no direct Help route.
- Final synthetic browser export at 320/390/430: actual care record workflow, 7-day history read-only, export/restart/account/damaged-store; separate exact storage-lock midnight test, same-zone reviewed historical save, zone-change rejection and original-zone edit. Help direct route + keyboard navigation and private Chat regressions also covered.
- Separate real credential loopback browser at 390: Help direct/return, one reviewed care record, cold restart, independent account, no task/reward writes.
- Installed Android existing care phase now explicitly traverses Help -> Water & sleep -> Help with saved record. Hosted emulator and physical owner acceptance still needed.
