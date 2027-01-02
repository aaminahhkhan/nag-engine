# 30 December — complete current-day offline readback for a dense week

Acceptance groups 2, 6, 7, 8, 10, 11, 13 (offline/readback and reviewed task actions), not an owner or release sign-off.

## Before and after
At 2d5bcef5 the real credential browser's fictional 1,008-entry future date made the entire seven-day cache exceed its 500-row safety budget. A fresh connected owner could read the full 5,190-minute workload, but a subsequent interrupted read showed no confirmed device plan. No task prefix was saved (correct safety behavior, insufficient offline availability). The previous dense test screenshots/logs demonstrate this before state.

Now after the same complete, owner-pinned and calendar-verified read, ordinary weeks retain version 1 unchanged. If the entire week exceeds the safe device budget, the app can keep **only the complete pinned current day**, with an explicit version 2 day-only scope. No future row is included; the scope is checked during decode and older version-1 readers reject it rather than pretending the week was cached. Empty confirmed days remain explicit, and if the day itself exceeds 500 rows the reader does not cache a prefix. Dates, owner, clock and unique identities are verified; there is no change to the server cap, rewards or task policy. If the week read is incomplete or a source identity is unverified, it cannot write a new copy.

The offline screen says exactly which date is saved and that upcoming days require a connection; ordinary weekly caches retain the existing copy. Large cached lists reuse the 40-at-a-time rendering control without hiding the total. The same optional authoritative status source and reviewed device-local check/edit paths remain in use. No intention is sent automatically, and the confirmed row remains unchanged until an explicitly reviewed canonical receipt. No new storage key, synchronization writer, production data or schema.

## Real entry-path evidence
- Exact signed-in bundle against the loopback fictional fixture, 320, 390 and 430 px (reduced motion at 430): complete 5,190-minute workload, 1,008-entry day; complete single saved current-day row; interrupted cursor, cold restart, explicit one-day scope, no future rows, then live refresh. At 390, recorded and cold-restored a check intention against the exact saved source, discarded it locally, restored the full live workload, and verified a foreign metadata response fails closed and explicit retry recovers. No task/reward/review RPC, page error or external request.
- Separate 390px 106-task Today fixture: ordinary complete 111-row weekly cache (v1), offline readback 40 → 80 of 111, exact current-day search and live refresh. Four final dense real-credential journeys; actual 320/390/430 scope cards and long-list footer screenshots inspected.
- Adjacent ordinary-cache regression: three actual credential task-detail journeys (320/390/430), cold restart, private edit review, lost save response and exact recovery, and nine synthetic offline draft/check/move journeys (three each at 320/390/430), including account isolation, stale revision and lost-response/cancel. **16 final distinct browser journeys**, including the four dense cases.
- 1,392 core tests (233 files), 37 notification tests (3 files), core/mobile type checks, 127 Python fixture contracts, 9 manifest contracts. Existing 91 credential groups retained; expanded an existing real dense test, no scenario removed. Native export passed; installed dense scenario and physical-owner acceptance remain unverified.
- Found independent regression from the room lane's aff26aae: the native QA command cached its package at import, but the signed-in harness later selects a different app package. The full Python suite caught the resulting wrong package in the instrument call. The command now constructs arguments from the current exact package at call time (both room snapshot and shared helper); a two-package fixture tests the contract. This is a harness correction, not evidence the in-flight room scene passed installed QA.

Exports SHA-256:
- Auth web 8ac8015a193d72b15923c3e4160b2fdca2758c7d980e6643c5f631a0bb14760c
- Synthetic web de7451dd4c5a7aca853dd8de074dd7b1101cf16677d3b3ad231a8bc36ab77cf2
- Android Hermes f09bfbc702c96cda35cb4ec01056c3d8d1e50f6cd010d21e98638a54048e3661

Full-week offline snapshots beyond the budget and current dates above the row limit remain intentionally unavailable, not silently truncated. No main/private preview/production updates. All 62 acceptance groups remain open until the required evidence and owner acceptance.
