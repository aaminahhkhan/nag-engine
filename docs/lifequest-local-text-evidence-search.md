# Find and review selected text evidence

Acceptance register group 43 / issue #7 item 42. The existing explicit local
text-file picker (UTF-8 .txt/.md, at most 16 KB) now supports literal local
word or phrase search and an optional several-line selection. Search
keeps original line numbers; long or unsupported rows are not interpreted
or truncated. Users can choose lines across searches/pages, see the exact
selection and character count, and transfer only the selected text in
original file order to the existing unsaved, editable progress note.
Selection exceeding the existing 400-character note limit is refused
without changing the earlier selection. Clearing selection, changing the
file, cancel, and stale owner/card/calendar scope preserve the original data.
The selected text is not a proof of completion; no task, deadline, rewards,
automatic scan, file change, cloud upload or model request occurs.
There is no persistent desktop connection or permission to monitor folders.

## Verification, 29 December 2026

- Actual signed-in loopback browser at 320/390/430 px: real selected file,
  unsupported/oversized bytes unread, original literal markup, page and
  search, exact multi-selection (including across two filters), overflow
  refusal, no-match with exact retained selection, clear/cancel without
  write, independent manual and X entry. At 390 px saved both chosen lines
  in original file order, verified exact card bytes and cold reload; 320
  and 430 retain single-line path. 430 deliberately changes the card from
  an independent browser tab before saving, then verifies refusal, fresh
  review, exact save and other-account isolation. No unchosen text,
  filename, external request or reward/task operations. Inspected real
  320px selection and 390px unsaved note screenshots.
- Export index-9b9c9fe2daef23b21abd0c2d519fed65.js SHA256
  301605d94cd6233a4f23c3b6fc74dcc257884fe28eb532badd2c31dd1a828934.
- Core 1267 tests / 211 files, notification 34 tests / 3 files, both
  TypeScript checks, JS/Python syntax and diff checks passed.
- Installed isolated Android test now exercises real DocumentsUI search
  and several-line review/cancel before its original single-line save,
  cold restart and owner-switch assertions. Actual new installed result,
  physical-owner acceptance and true consented desktop pairing remain
  open. No production data, main or private-preview changes.
