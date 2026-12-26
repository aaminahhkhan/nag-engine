# X: precise topic recall in private, editable memory

Previously X could repeat at most the three most recent notes in a category,
even when a person asked about a specific older topic. Natural explicit
questions such as “What do you remember about my exam prep?” now search
the current owner’s consented, non-expired device notes. Only the literal
normalized words are matched (a small explicit set of common singular/plural
and prep/preparation equivalences); all requested meaningful words must
match. Exact phrase matches come before split words, then the most recent
note and stable ID. The result shows at most three and counts only eligible
matches, never private or expired notes, and does not invent facts. General
study/routine/rest/all recall remains available.

The lookup verifies the exact current device bytes and owner/calendar/active
chat scope before displaying replies. Topic text and note contents are not
sent to a model, provider, server, or stored chat history; a recognized
unsent topic draft is not persisted either. History saves only a generic
request and the existing recalled-note redaction marker. The focused
result cards show their category/type, actual note and a direct review link.
Selecting one verifies the source again and opens the existing editor with
the same ID only if consent, date, owner and note still match. No automatic
save, task, reminder, or cloud share. Peer revocation/change immediately
hides historical recalled results; no match doesn't disclose whether
private/expired notes exist. Existing general recall also now verifies
current bytes and hides unavailable/stale notes.

## Exact verification

- Core and mobile typechecks; 925 core tests / 168 files, 28 notification,
  73 Python (including shard contracts), syntax/diff check pass.
- Synthetic Expo export index-3fd04f5c87599616679f9f7ae6d48944.js
  SHA-256 997ccdc302e81d7bcfd159b4b19e5e1ea0b2f550644b38248e3ef34d24fa6431:
  nine actual 320/390/430 browser journeys pass (topic recall, opt-in
  device chat history, focused memory/cloud review). Older exact matches
  rank ahead of unrelated recent notes, 3 of 4 eligible count, private and
  expired never shown, recognized query/result not in persisted history,
  no provider or write, exact editor opens without changing bytes, peer
  revocation hides previous answer, and other owner sees their own notes.
  Actual 390px screenshots inspected.
- Credential fictional loopback export index-74fe891597caa954cf1a1d080e6abea6.js
  SHA-256 ad76f95489d5cd290e80ca5b368e25428141b1ba1ea801d21a5a9c6342736167:
  three full owner promise/memory journeys pass at 320/390/430, including
  private default, explicit consent, ordinary and topical recall, exact note
  editor and unchanged data, forget and switch accounts.
- Added one independent signed-in smoke to the manifest (now 132, prior
  131 retained), and installed Android private/consented topic recall and
  exact editor journey; hosted and physical device results pending.
- Prior 47514d2 full integration 51975515681 passed core/offline, build,
  all eight shards and exact aggregate 160704771755. New exact candidate
  still needs its own hosted results and owner acceptance.

No production data, main branch, private preview or other repository changes.
