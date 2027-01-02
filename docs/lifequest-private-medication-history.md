# Private medication history by original scheduled dates

30 December 2026 — canonical review branch, starting from 04f736ab.

## What changed and why

Actual credential-signed-in 320px baseline from the preceding tested export showed a long newest-first correction list (20 rows at a time) with no date selector. Sending “Show private reminder history on 2026-11-18” opened an unrelated new-reminder form. The user was asking to read existing records, not to add a dose or schedule.

- Home → Health log → History now filters all saved records by 7/14/30 dates or one explicit original scheduled date. All dates remains the default. Exact date entry validates the complete date before applying it; the count and ordinary pagination are based on the complete filtered set, not just displayed rows.
- Date ranges end on the profile date when selected; original scheduled dates and pinned schedule timezones are not remapped. An older correction recorded today remains with its original scheduled date. Legacy untimed entries and original correction chains remain visible. No recorded entries is not a missed dose or a health conclusion.
- Each record has distinct original scheduled and recorded-time labels, semantic outcome colors and the existing exact slot review. Only the latest valid record can open its slot; returning retains the chosen date filter. Existing safety guidance and reviewed correction pathway remain intact.
- X recognizes explicit history requests (including a date, today/yesterday, or last 7/14/30 days) and opens the ordinary History reader on that selection; invalid history requests clarify instead of opening a blank editor. Quick actions search includes the private history route. The entered private date and schedule/outcome details never become a chat draft, persisted transcript, AI payload or network request.
- No new data store, medical timing recommendation, inferred intake, rewards, reminder creation or automatic write. The reader waits safely for the local records to load, and an actual peer change removes stale output until the normal explicit retry. Current owner/profile date/zone scope is checked; signed-out/other-owner results are separate.

## Actual verification

Baseline was the preceding local exact credential export (JS SHA256 d20806ef23b5ddcd2b077f78bce719c4513cbf18d8c6c22b3149cfed127870b0), actual loopback auth, fictional pinned records only. Captures show the old list and unrelated reminder form. Final actual 320/390/430 captures show the focused date selector and colored correction records, including an old record outside the first page, its later correction, a legacy entry whose original schedule uses a different timezone, and a no-result date. Date controls at least 44px and no horizontal overflow. Direct chat persists only a generic receipt; exact storage bytes unchanged on read. Actual 390px peer edit requires retry and sees the new exact record; actual 430px account switch reveals empty second-owner history. The original exact slot can be reviewed without creating new entries.

Final source verification: 12 genuine credential phone-width journeys (history, schedule replacement, weekdays, auth at 320/390/430), 12 adjacent synthetic (private chat, quick tools, original timezone, private reminder planner at 320/390/430), and 4 offline room viewport journeys including earlier drawer notes and separate furniture controls = 28 distinct browser journeys. 1,436 core tests/246 files; 37 notification tests; 132 Python fixture tests; both TypeScript checks, JS/Python syntax, 104 credential groups (all prior 103 unchanged). Native care phase now creates a fictional current-day reminder, records two explicit outcomes and revisits both via exact X history; checks an empty other day and returns to normal care. Existing actual alarm and schedule tests are retained. Native quick-action test now verifies all three medicine results. New installed and physical owner acceptance remain pending.

Four separately exported final bundles, SHA256:
- Isolated credential web: face9ecf2b6c7828e9a3bdbc8a90a8d339852e2237c2160c22eb674ded47a290
- Internal synthetic signed-in web: 1ab8220913a39b20b001cab5562f38121daceedc9decd2162dbf6f162bbc1461
- Internal offline room web: 696b6ab106a512e3d7c4bc2d3eba3b92e96a0db4c851c8f5951070285eb18265
- Isolated credential Android Hermes: b2b5f9970284990a6509fc88e3789a51c0c15681be8ffa45eb970d7608d5fc39

Hosted previous sibling f868 integration passed (52720876368), resolving the prior 6ae room failure in the separate room lane. 6ae Agenda Android passed (52718045110). Parent 04f reward ledger passed; later integration/Agenda/signed-in native remained queued or running when checked. All 62 acceptance groups remain open; no main, production, private preview, or other repository changes.
