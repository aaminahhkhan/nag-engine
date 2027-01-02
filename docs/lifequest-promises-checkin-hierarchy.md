# Promises: give today's personal check-in a clear place

## Reproduced gap
The previous signed-in Active view at 320/390px had a generic oversized introductory panel and competing raised history/end controls on every vow. A person looking to record today's result had to distinguish multiple equally prominent controls. The creation and past tabs already had their own purposes; the existing room art is unrelated and unchanged.

## Changes
- A compact illustrated **Today's promises** summary keeps the exact task/prayer status and counts only personal vows with a known unsaved result. An unknown result is not counted as a missed or pending check-in. No pressure to fill slots.
- Each unresolved personal vow asks “How did today go?” with equal-width semantic sage/red paper choices. Both answers remain valid, immediate self-reports. A saved or unavailable result remains locked; existing pending-review locks now also look disabled.
- Active saved-result disclosure is a secondary, 44dp-or-larger action with explicit expanded state and meaningful accessible name. Past history retains its original prominent action. End is a quiet underlined 44dp link; the existing explicit confirmation remains visually destructive. No action or historical data was removed.
- Existing creation/review, history pagination, original/corrected result, linked evidence, Trust and reward logic are unchanged. No new backend or production changes. The isolated fictional signed-in fixture now supports the existing reviewed vow RPC with exact owner/day/zone, idempotent return of an existing result and daily Trust cap for the actual client test only.

## Verification
The actual signed-in web build uses a fictional loopback account, its real existing client and actual Promise route from X. At 320, 390 and 430px (reduced motion at 430), the expanded test verifies the two primary choices have equal geometry, all four interactive controls have at least 44px touch-target geometry (allowing a 1px measurement tolerance) and WCAG AA 4.5:1 text contrast. It verifies the initial exact personal count, a previously corrected vow is locked, end review/cancel does not write, history expands/collapses, one kept and one broken check-in update their exact cards and count, then re-entering from chat still shows the saved result with no duplicate writes. RPC arguments use the exact owner/profile calendar, and no separate reward writes occur.
- Signed-in bundle SHA-256: 9135475ba00ce86329f6fbed1cc9dd3b290fc8c93aa7cfcfc8220c3f480432f1.
- Synthetic browser bundle SHA-256: 900b7ef263ab17120ff3cf4e36d4cde1b7456ce933aee042f2563c6063d2e527.
- Actual 320 and 390 active screenshots and 390 saved-state screenshot were inspected; this is not owner visual acceptance.
- Adjacent synthetic browser: promise history and correction, reviewed creation/capacity, historical one-off, repeating/weekly, prayer review all passed at 320/390/430px (15 distinct scenarios). Together with the actual signed-in three widths, 18 browser journeys passed.
- Core: 1,265 passed in 211 files; both TypeScript checks and JavaScript/Python syntax pass.
- Hosted exact-head checks, signed-in installed device, real owner visual/physical acceptance and all 62 full-scope acceptance gates remain open.
