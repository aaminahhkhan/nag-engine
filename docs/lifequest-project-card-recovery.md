# Explicit recovery of a locally damaged card library

## Reproduced problem

At the previous review head ece0750, a genuine signed-in browser could author two independent cards through X, but one malformed record in the same local document made the entire Project Cards library unavailable. The original was not overwritten, but Retry could not recover the valid work.

## Behavior

- Inspect only the exact current owner's local card document. A fully valid document opens normally; a partial document with independently readable cards presents a separate recovery review. Malformed JSON, an entirely unreadable library, and duplicate identities are not guessed or reconstructed.
- Recovery is explicit: review counts, card names/dates and saved history summaries, then confirm. Cancel is read-only. X cannot read a partial unverified library for planning.
- Preserve the original bytes under the exact owner-specific recovery key, verify the saved copy, then compare-and-replace the exact previously reviewed source. A different original copy blocks a new recovery until the user explicitly manages the old one. Storage failure, concurrent tab updates and account changes refuse unsafe replacement.
- The active library includes only independently readable cards; originals remain exportable under **Settings → Your data & privacy → Plans and notes on this device**. Confirmed deletion of the account includes its recovery key. Removing the preserved original has its own irreversible-action confirmation, does not alter the active library, and never happens automatically.
- The flow is local-only. No task, study alert, reward, trust, network/AI request, or automatic completion is created. Existing active reminder settings are not changed by recovery. This is preservation and selective recovery, not a cloud backup or a universal JSON repair tool.

## Verified

Credential-authenticated loopback browser, three fresh isolated owner fixtures at 320, 390 and 430 px: authored two legitimate cards and progress notes; introduced a malformed test row and at 430 duplicate identities; exact retained bytes, explicit cancel, backup write denial, source write denial and restart, stale peer refusal, export of exact original, review removal/cancel, differing retained-copy refusal, selected re-recovery and cold restore, malformed JSON no reconstruction, and account isolation. No private data used. Actual screenshots inspected.

Credential web export SHA256: `2ac5fb162d0996b15f564888228a9f36dc591c4f558871fa7f5cc8ad4cf2b8a2` (index-d7f8399d32d55cad5b06e5d973c1ab53.js). Three-width adjacent archive/restore, card editor and progress batch: 9 journeys. Synthetic signed-in export SHA256: `58254683ed4f1dacb55f4a78d4f2096a530a50302563b22cef49688a8e08616c` (index-44a0babfcf545462f708c3ff6dfed0f1.js); existing syllabus, data archive, folder scan and portable transfer: 12 journeys. Internal test-mode export SHA256: `112d060b20719f855982bbf39bfd92da86f5afef86a44c6b4475db2e6102b72e` (index-3344ee7b414b1d29398a1ff5beccc26f.js), all three study authoring/quiz/timer/account-isolation journeys pass; the earlier normal-auth harness was not the internal test harness. Three additional offline-calendar review journeys passed all target dimensions and actions after the preceding hosted 390px failure. 30 targeted and adjacent browser journeys total. Core 1248/211 files; notifications 34/3; fixture 81; core/mobile typechecks pass.

Added three fresh fixture browser journeys to signed-in workflow; exact hosted rerun pending. Native corrupt-storage injection and physical owner acceptance not yet verified. All 62 full acceptance groups remain open. Main/private preview/production unchanged.
