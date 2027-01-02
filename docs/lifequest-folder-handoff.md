# One-time, private computer folder handoff

This adds a manual cross-device route to the existing project/exam filename evidence review (issue #7 item 42; acceptance register group 43). It **does not** implement desktop device pairing, a background scanner, live filesystem synchronization, file-content analysis, or automatic completion.

## How to use it

1. Open the LifeQuest browser on the computer that holds the work folder. Project cards → **Check project files** → **Use a folder list from another device** → **Make a list**.
2. Choose the narrow folder you intend to share. Review the number of names and capture date. Select **Download private folder list**. The browser creates a local `lifequest-folder-list.txt` file. It contains all names in the chosen folder and the reported modification timestamps, which can themselves reveal private information. Keep it private. The application does not read the original file bytes, relative paths or account data.
3. Move that small file yourself to the destination device using a method you control. On that device, open **Check project files** (or ask X “Check my project files”), open the transfer tools, then **Open transferred folder list**.
4. Review exact and possible matches against your saved active cards. Nothing is selected or saved automatically. Existing newer clues and duplicate names are not overwritten. Choose the clues to save. The destination card records the date of the transferred list separately from the date of your review and X describes the clue as historical, not a current check of the computer.

The file is not an account backup, and does not transfer cards or any original document. The selected filename saved on your own card is still only a clue. It does not mark an exam, project or task complete.

## Scope and failure behavior

- Strict versioned JSON inside a UTF-8 text file, at most 16 KB and 1,000 names, and the existing maximum of 100 active cards per review. No partial listing on invalid/oversize input, extra fields, path, unsupported names, malformed encoding or future capture date. Select a narrower folder if needed. Duplicate names remain duplicates.
- Export requires explicit local browser selection and a separate download action. Import requires explicit selection of just that transfer file. Android uses the existing bounded system text-document picker; no new native permission or background service. Review is guarded by card/account/profile date/zone; cancellation, stale review, concurrent storage write or changed account fails closed.
- A transferred clue is stored only on the selected local account's card; original capture and import review timestamps stay distinguishable. No original file access on the destination, contents, automatic reward, AI invocation, cloud write, automatic upload, or future background access. List dates are user-provided historical metadata, not authenticated proof.
- Independent phone browser QA uses synthetic data. Installed Android execution and owner physical-device acceptance remain separate gates; no production data or release publication. Explicit opt-in authenticated desktop pairing, if added later, needs its own threat model, user-approved folder scope, connection revocation, stale/offline behavior and real cross-device tests.
