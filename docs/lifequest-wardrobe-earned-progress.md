# Shop shelves and correct earned-cardigan progress

Acceptance groups 46 (wallet and Shop), 47 (earned unlocks), 51 (wardrobe), 62 (release quality); issue #7 items 07–08, 49–51, 53, 55, 60–62. No full acceptance group is marked complete.

## Actual defect on predecessor

The exact predecessor `2472ae2bce0ff48e364b2bd912e847a6fad82b17` with a real fictional signed-in account, nine saved completed ordinary tasks and two saved claimed focus sessions correctly labeled the ordinary Shop cardigan card as “Complete 3 focus sessions.” Its **Try on** dialog, however, said both “Earned after three completed tasks” and “Earn this by completing three real tasks.” The canonical reward mode is focus-based, so task checks alone must never suggest cardigan eligibility. This was reproduced at 320×640, 390×844 and 430×900; no purchases, equip or focus action were issued in the reproduction. The previous catalogue also required scrolling past room goods to find outfits, and the wallet was no longer visible after scrolling away from its top header. [Previous card 320](evidence/wardrobe-progress/before-card-320.png) and [incorrect preview 320](evidence/wardrobe-progress/before-preview-320.png), [390](evidence/wardrobe-progress/before-preview-390.png), [430](evidence/wardrobe-progress/before-preview-430.png). Exact predecessor credential web SHA-256 `5d1e6b32bbd065cc5d88e698f72f62b4260b88107f475743314e80082ce914b1`.

## Corrected normal Shop flow

The existing Shop keeps its existing product art and purchase/equip/preview paths. A fixed compact wallet strip reports the current confirmed wallet while browsing. Four palette-distinct, keyboard/touch-accessible shelf shortcuts jump within the same catalogue to Room goods, X’s wardrobe, Your look and Grace passes (no new inventory or duplicate sections). The exact headings resolve the scroll location at the moment of selection (live DOM geometry on web; measureLayout against the actual native scroll content ref). Web focus moves to the selected heading, and the wallet stays fixed. If measurement is unavailable, the interface offers ordinary scrolling or retry instead of silently jumping to an old offset. A failed reward refresh explicitly labels the last confirmed amount, never an invented balance.

A shared pure presentation derives the cardigan status from the current owner-validated reward snapshot:
- Durable owned garment first, independent of later/lower focus or task counts. A preview never invents eligibility or re-locks earned ownership.
- Canonical focus mode: actual claimed focus count, e.g. **2 of 3 claimed focus sessions**, with explicit explanation that ordinary checkmarks do not unlock it. New progress meter appears in the actual card and preview. An explicit **Open Focus & earn** leads to the existing timer, not an auto-start/claim.
- Explicit legacy capped mode: actual verified completed task count, clearly labeled the earlier rule. No contradictory focus action. Unknown earning model or inconsistent data does not guess; refresh is offered. Server-reported eligible-but-unconfirmed ownership encourages a refresh without locally granting or equipping an outfit.
- Progress is never sold; ownership, equip, wallet and all server eligibility/policy/transactions remain the existing contracts. In the wardrobe modal the action footer stays fixed and visible even on a 320×640 phone; artwork/details scroll. Stale refresh shows last confirmed progress and refuses the direct focus action until a fresh verified view.

No Room source, image assets, native production module, schema, reward weights, actual ownership/eligibility rules or payment flow changed. The regular Shop outfit artwork remains the existing standing/sitting try-on.

## Actual screen evidence

| Step | Running app |
|---|---|
| Shelf navigation / fixed balance | [320](evidence/wardrobe-progress/shop-shelves-320.png) |
| Exact Grace shelf after catalogue load | [430](evidence/wardrobe-progress/exact-grace-shelf-430.png) |
| Actual 2/3 progress on the selected catalogue card | [320](evidence/wardrobe-progress/locked-card-320.png) |
| Correct locked preview with fixed Focus, Refresh and Close | [320](evidence/wardrobe-progress/locked-preview-320.png) |
| Direct existing Focus & earn, no session started automatically | [320](evidence/wardrobe-progress/focus-ready-320.png) |
| Actual explicit start → halfway check → claim, one ordinary reward | [320](evidence/wardrobe-progress/legitimate-focus-claim-320.png) |
| Server-owned cardigan, not equipped automatically | [320](evidence/wardrobe-progress/earned-without-equip-320.png) |
| Explicit equip and cold reload | [320](evidence/wardrobe-progress/owned-after-reload-320.png) |
| Unavailable refresh, last confirmed progress and disabled earning CTA | [390](evidence/wardrobe-progress/unavailable-preview-390.png) |
| Actual separate legacy-capped account, two existing completed tasks | [430](evidence/wardrobe-progress/legacy-capped-locked-430.png) |
| Different focus-mode account, durable ownership with only one current focus | [430](evidence/wardrobe-progress/durable-legacy-ownership-430.png) |

An initial intermediate candidate proved the new real earn flow but at 320 the Close action was below the scroll fold; the final palette-distinct navigation and fixed preview footer were then verified visually. A strengthened 430 keyboard check exposed another actual intermediate defect: the Grace heading rendered before the reward catalogue loaded, leaving its older layout offset cached. Jumping to Grace instead returned near Room goods ([actual failure](evidence/wardrobe-progress/intermediate-grace-jump-430.png)). The final jump measures the live target rather than trusting that earlier offset. The first intermediate 390 legacy check expected 1 completed task; the independent ordinary Agenda fixture already included a historical completed row plus the one explicitly seeded, so the actual valid count was 2. The final assertion checks both actual saved occurrences, not a lowered threshold or a policy change.

## Exact primary browser, build and proof

All three final actual fictional credential journeys passed at 320×640, 390×844 and 430×900 (reduced motion and keyboard jumps to all four exact shelf headings, including Grace after delayed catalogue load, and Escape return at 430). Nine saved ordinary task completions and two previously claimed focus sessions did not unlock the garment; opening the preview or Focus & earn did not write a focus session. Then the user expressly starts 15 minutes, confirms halfway and claims once through the existing actual fixture flow (controlled time, no real reward). One +15 XP/+1 Coin receipt, wallet 40→41, third session recorded; returning to ordinary Shop receives owner-validated earned cardigan, still not equipped; only an explicit Equip action changes apparel. No purchase or other mutation, same wallet after reload. 390 verifies actual 503/retry/stale action refusal; 390/430 verify a different legacy-capped owner remains locked with two completed tasks, then a different current focus-mode owner with durable earlier eligibility retains the garment despite only one focus. Fixed wallet/footer geometry, 44px touch targets, no horizontal overflow, no browser errors or external requests. Separate preliminary and predecessor cases not counted among final passes.

Exact final signed-in credential web SHA-256 `5e6e59f1a3c80f00bba867e200096efdd8420ee6489f1101445943a57481c4bb`; synthetic web `442cbb829bef6a6e5e52d7d8d493ab5775693568fcdfeebc11906ad2b39cbd24`; isolated Android Hermes `4a119e94b18726b4e039651e84594c405c31f51c111c878a2f2f51f8fb9b3e85`. Core helper unit tests cover focus vs task volume, explicit legacy, known eligible, durable owned and inconsistent/missing source. Native existing focus phase now checks Shop shelf navigation and 1/3 progress after its actual one claimed session and cancelled peer, without changing its original assertions. A new loopback fixture unit verified authorization, real simulated claim/cancel, correct native preview count, refused unowned equip and unchanged wallet. Native execution is authored only; no installed or physical-device result is claimed.

Supporting checks on unchanged core, fixture and notification source: **1,708 core tests / 289 files, 50 notifications / 4 files, 174 Python fixture/manifest tests**; both final TypeScript checks and three exact final exports completed. Credential manifest 201→202 append-only (four shard plan preserved). The intermediate fixed-footer build additionally passed six actual credential focus-peer/daily-gift-history journeys and eighteen synthetic Shop, player-look, paid-style, Grace, earned-theme and Blue Hour journeys. Those intermediate results are separate from final candidate evidence because the two mobile shelf components subsequently changed. All 62 full acceptance gates, hosted CI, installed Android and physical-owner review remain open.
