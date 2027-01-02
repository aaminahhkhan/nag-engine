# Personal achievement proof cards

Scope: Issue #7 item 54 (achievements and optional evidence); current full-scope register group 44 (user-defined proof/photo/text). This is a working feature increment, not complete release acceptance.

## User journey
- Achievements separates personal memories from existing server-awarded milestones. Create a title and explanation, choose a real photo (or take one on mobile), and review the resulting card before keeping it.
- Photos are resized to a maximum 1024-pixel side and re-encoded locally. The record keeps a JPEG copy, not a source pathname or original metadata. No camera access is requested before the explicit Take photo action.
- X asks to see the evidence and gives a small celebratory response after storage succeeds. The app verifies that readable photo evidence and a note exist, not whether the claimed event actually happened. It does not award trust, XP or Coins based on self-reported evidence.
- A confirmed card is account-keyed local memory; canceling review stores nothing. Removing an achievement requires confirmation and removes the saved card/photo copy, not the user's original gallery file. Storage errors preserve the draft and damaged records are not reset to empty.
- Existing milestones, reward ledger, Coins, and shop are unchanged.

## Acceptance evidence
The accompanying core and signed-in synthetic browser tests check validation, real file selection and size normalization, review/edit/save, distinct account views, reload, preserved damaged records, deletion, and no rewards writes. Use the Android bundle build to check integration; a native camera/gallery and physical device test are still required. Cross-device proof sync, any server review workflow, trust effects and owner-selected achievement slot gates are separate open work; do not pretend the local card is cloud-verified proof.
