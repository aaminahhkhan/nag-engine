# X chat — exact saved task lookup (26 December 2026)

## User journey
Before: sending `Find task: Check tests` to the actual 390px build returned “I didn’t quite get that”; asking for today's progress returned only aggregate counts.
Now: Chat with X → Quick actions → Tasks → Find a saved task, or type one of:
- `Find task: Check tests` — exact current saved title, 30 past profile dates through 365 future dates.
- `Did I finish Check tests?` / `Task status: Check tests` — today's actual entries, not an action to complete them.
- `Did I finish Check tests yesterday?` or `Task status: Check tests on 25 Jan 2027` — one exact date in that range.
- `When is my task Check tests?` — today through the next 365 days.
Quote a title that literally ends with a date phrase. Ambiguous weekday/yearless dates request an exact date.

The focused read-only card shows separate results for duplicate names, saved dates and clocks, pending/checked/skipped evidence, archived past entries, personal corrections without altering the original, and carry-forward references. Blue/sage/muted status surfaces and a visible radio selection lead to one primary Open date action; 44px controls, bounded progressively disclosed list, explicit refresh/close. The action opens actual Day History, exact-day Timeline, or the long-range Saved Plan, never another task or a write. If more than 24 entries match, ask for a single date (or open that date directly if already specific). Empty means no exact saved record, not proof of no work or availability.

## Correctness and scope
`chat_saved_task_lookup` is a stable security-invoker function with empty search path, explicit authenticated execute grant and owner/date/zone checks against the current profile. Owner/date indexes and exact normalized-title comparison; SQL wildcard characters are literal. Bounded 25 candidate rows, no incomplete result presented as unique. No ensure/prepare, day closure, history edit, completion, carry, XP, Coins, Trust, notification or model request. Only already-saved occurrences; future routine projections remain in Saved Plan. Past archived rows use the **current saved title**, not an assertion of the original title. An account/calendar-bound client parser refuses malformed, foreign, mismatched, duplicate or unordered results; canceled/unmounted/stale responses are ignored. A fresh explicit retry is required after failure, and status is not written into the permanent chat transcript. Existing explicit completion/undo review is unchanged. Online-only read; offline or unavailable calendar cannot produce a false empty answer.

## Actual verification (local isolated)
- Baseline exact `fcc1227` actual 390px screenshot, bundle `index-c90b31c2dd6376e5546aa40ddc070971.js`, reproduced missing intent.
- Final synthetic browser `index-7680a06cbd50d1b61ffce82059f30782.js` SHA256 `58f252407128bd4a37aea7543a4b011fbfbe476198e9060968f6ef1512f97597`: 320/390/430px exact lookup, current/older/far date routes, corrected/archived status, duplicates, empty/overflow exact day, foreign/error/retry, delayed response, account switch, no model or business writes. Inspected screenshots at all three sizes.
- Final separate real-credential fictional loopback `index-a88e6f315f9b8ee382cc3225a80fdef3.js` SHA256 `34d75e7c50245f45c55efafccfc01ae5e6a4be68249bc795d2d5dcbacb1b3b7f`: actual 390px login, current status, archived past row, far-future clock, no unmaterialized routine, cold reload and another account; unchanged wallet, no external requests or business writes.
- All 913 core tests (167 files), both type checks, 28 mobile notification/recovery, 42 fixture/native phase/launch tests passed. Full-migration isolated PGlite test exercises exact names/dates, archived/corrected/carry rows, already-saved routine rows, no materialization, wildcard literal, too many, anonymous/foreign/date/zone refusal and unchanged entire task/occurrence/game snapshot.
- Native QA now enters the real chat with the actual credential fixture, reads current pending and archived checked evidence and captures installed screenshots; hosted run pending. Actual production RPC migration, physical phone and owner acceptance are deliberately not claimed.

No production, main, preview, or other repository touched. Full 62-group acceptance remains open.
