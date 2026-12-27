# Selected local text evidence for a work card

**Scope:** issue #7 item 42 (opt-in evidence), canonical acceptance register group 43. This is an actual browser workflow, not automatic analysis or a file-monitoring service.

## User journey
1. Open a saved active project or exam card, choose **Log progress** (or Records → Log progress), then **Review a text file**. The ordinary manual note editor stays available.
2. Explicitly choose one UTF-8 .txt or .md file (nonempty, at most 16,384 bytes). Unsupported type/name/size is refused before reading. Invalid UTF-8/control characters or mismatched byte length are refused after reading. No directories, unrelated files, background checks, markup execution, or model calls.
3. See the temporary file basename and paginated literal lines; each selectable row preserves its source line number and text (surrounding whitespace trimmed as for an ordinary note). Longer than 400 characters is explicitly omitted, never silently truncated. Pick one line, then **Use selected line**.
4. Review the editable note, exact saved card and profile calendar date. **Save progress** writes only that note to the existing owner-local project progress history. No filename, path, file handle, full document, unrelated lines, remote write, task completion, study credit, XP, Coins, or alarm changes. Cancel at either step or leave the editor to discard. A reviewed note remains editable/removable by the existing note controls.
5. If card/owner/day/zone changes, refuse stale selections/writes. Capture scope before opening the file picker and discard async reads from a retired scope. The existing exact snapshot/CAS write prevents a stale tab from overwriting another card edit.

The file picker is browser-only in this checkpoint. Native Android continues to support explicit metadata-only folder review and manual progress notes; native selected plain text content review, PDF/Word/scanned documents, and arbitrary file interpretation are **not** implemented by this slice. No file permissions beyond the chooser. A selected file is not proof that a task is complete.

## Verification
Exact signed-in fixture export: `index-f7bdac606ab29be054d7261ab0498a63.js`, SHA256 `08be80e6b57e725d6545440bcd5c791def395fb90612d607a46e9eaeb37abaa5`. Three actual 320/390/430px browser journeys use real fictional credentials, author a fresh card from X, choose real test files through the browser chooser, verify unsupported PDF/oversized input never reads bytes, literal Markdown/HTML text, explicit line pagination/selection, cancellation and exact saved local note, no leaked filename/other line/server mutation/model requests, cold reload. 320 additionally cancels a delayed actual read before continuation; 430 uses actual peer UI to change the record, rejects stale write, fresh retry and separate account isolation. Screen images inspected. No real user file was opened.

Exact synthetic regression export: `index-a1fd5b8170e6965d27590a566c845122.js`, SHA256 `4a87e225ceb284f1e9ab6a573cea390e666ee330f930636cd88a606203c7e010`.

Core 998/181, notification 33/3, Python 84, both TS, syntax and whitespace checks pass. Hosted actual credential browser tests wired into existing signed-in QA. Physical-owner acceptance remains open.

Prior exact ef7ef15 installed learning job 161033497658 passed including exact named learning task, booked chapter recall and named revision, no reward. Actual artifact 17964828836 screenshots inspected. Care job 161033497613 failed with native Agenda-history unavailable; artifact 17964204360 actual XML and screenshot showed explicit retry state and the logs showed read-only IME transport retry and lost adb reverse at cleanup. The shared successor c64789d (only room airplane/QA files changed) all four workflows green, including care 161038266423 and learning 161038266399. No assertion weakened or product change based on one transport failure.
