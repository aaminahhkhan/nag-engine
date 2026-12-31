# Help that opens the actual tool

## Observed problem

On the exact parent `4e836ea0`, the real credentialed 320px browser search “phone alerts” offered generic Settings. Opening it showed the Profile (name and gender), while the reminder section was closed and below the fold. Searching “written memories” gave no matching feature, although the real private shelf existed. This is a discoverability/navigation problem, not a missing reminder engine.

The evidence below is from the actual locally exported app with fictional account data, not mockups or personal owner records.

| Before: wrong section | After: precise choices | After: opens actual reminders |
|---|---|---|
| ![Help sent to generic profile](evidence/help-focused-320/before-profile.png) | ![Two distinct phone alert routes](evidence/help-focused-320/after-search.png) | ![Actual reminder settings open](evidence/help-focused-320/after-reminders.png) |

| Before: no matches | After: opens real private shelf |
|---|---|
| ![Written memories unavailable in guide search](evidence/help-focused-320/before-written.png) | ![Actual private notes shelf with Help return](evidence/help-focused-320/after-written.png) |

## Implemented

- General Settings still opens Profile. Five focused guide destinations open the same existing modal directly at its reminder/quiet-hours, phone alert categories, prayer/calendar, daily check-in and optional local AI sections. A single typed entry replaces the two old entry flags. No duplicate settings panels, changed defaults, save policy, model call or phone permission prompt merely by opening a guide result. Closing the settings sheet preserves the active Help search, and entering Home settings later still opens Profile.
- Help's time-zone review uses the existing canonical reviewed editor. Returning without an apply goes back to Help-backed calendar settings instead of unexpectedly switching to Home. Existing Home route behavior remains.
- “Prayer history” opens the exact owner/date-bounded, read-only saved-history screen; missing records remain unknown, never a judgment about prayer. “Written memories” opens the same existing private device shelf and exact reviewed save/discard guard, with Help as the actual return. No auto-created note, photo proof, reward or chat transcript. Ordinary X chat still opens the same shelf and returns to Chat.
- X's memory and Focus & earn also return to Help when explicitly opened there, not to an unrelated screen. Help explains that the server-timed earning session is distinct from card-local study timers. Existing Home, X, Journal, room and other routes are preserved.
- Existing four topic tabs, category colors, search deduplication and local-only search remain. Focused settings get distinct discovery identities so a broad query can offer genuinely different controls instead of incorrectly deduplicating them as generic Settings.

## Verification in progress

The parent baseline confirmed the wrong expanded group and no matching written memories; its first test attempt used an overly strict absent ARIA attribute assertion, then passed with the actual visibility and expansion checks. On the candidate, initial 320px genuine browser reached every actual destination, but the test categorized the Focus & earn owner-bound read-only `view` RPC as a mutation. The stricter corrected check requires the real expected owner, action `view`, null session and minutes, and rejects all other focus operations. All three credential widths passed the complete route exercise after that correction. No production state is touched. Further final regression evidence follows below.

The precise Help prayer-history entry also opened a fictional account with real fixture marks, not an empty mock: the saved 7-day total and the previous day's saved window statuses match the ordinary Home/Chat/Journal reader. The actual 320px screenshot below shows those fictional results and the Help return control.

![Actual saved fictional prayer history through Help](evidence/help-focused-320/after-prayer-history.png)

### Exact final test results

**25 distinct final browser-width journeys PASS:** 3 strengthened genuine Help credentials (320/390/430) including actual empty prayer-history readback, 9 genuine original Auth, X written memories and prayer history (320/390/430 each, including actual marked fixture records opened from Help), 4 synthetic Help (base at 320/390/430, Plum at 390), 3 synthetic Settings peer/leave/save recovery (320/390/430), 3 synthetic profile timezone reviews (360/390/430), 3 synthetic local AI settings (320/390/430). The earlier three direct-route passes before adding the actual empty-history wait and first diagnostic failure are not counted twice. Search results and direct Settings sections manually inspected at narrow and wider phone sizes; real Help labels retain at least 4.5 contrast and 44px controls in the full guide tests. No hidden writes, automatic focus start, model request or payment merely by opening the guide. The genuine original Auth flow still verifies actual settings edits, separate users, task checks and logout.

1,507 core tests / 258 files, 41 notification tests / 3 files, 161 Python fixture/partition checks, both TypeScript checks, JS/Python syntax and diff checks passed. Appended only credential group 128; all preceding 127 definitions identical. Previous manifest SHA-256 `b8edca30acfa05d7d884a26a9f7ecdb90bfbc26a52d624168f76a28453e10194`, final `2be6d4ee89394bfcc586d27a9eeaef4c84f3b01f99c0df0401cff657644580c2`, shard plan passed.

- Exact parent genuine credential web SHA-256 `10280b043e05782a8dc6b5e3d2d2e0aa062444c031b20b50243652f2bc3e37a8`, matching previously recorded parent build.
- Final genuine credential web `13fbedd572bec6f96873d47af4dad7e44f74c0531fece5264416125a32117b42`.
- Final synthetic web `e6bce6e2d719ca4f2b686ed2c1f28e4363cc0b928f3a93cf1065bdf1d269574b`.
- Final isolated Android Hermes export `a948f1c13842fb1042099f11ef418d46059f3780b9163de20bf3cb29ccc57052`, not installed proof.

Added real native Help → phone alert settings → Help preserving query, and Help → written memories → Help to the existing required account phase. Installed exact-head verification remains pending; no owner acceptance, production/main or public release claim.
