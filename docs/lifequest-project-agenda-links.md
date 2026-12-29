# Related Agenda work on long-term cards

Acceptance groups 14, 20, 21, 39 and 62; issue #7 items 35, 36, 41 and
60. The person can now explicitly associate actual short-term Agenda
work with an ongoing project or exam without creating a second task or
confusing task completion with completion of a long-term responsibility.

## Actual entry and behavior

- Cards → an existing project or exam → **Overview → Related Agenda tasks**.
  The disclosure is compact when closed. **Find an Agenda task** searches
  an exact saved one-off name (optional explicit profile date), using the
  already verified and bounded last-30 / next-365-day task lookup. A routine
  is not a one-off reference. Duplicate names are separate date/status/entry
  choices; no title-based automatic link or guessed matching.
- Select one result, review the exact task, then confirm. Nothing changes
  until that confirmation. The app rechecks the selected exact task and
  occurrence, current canonical date/title/status/archive state, account,
  saved profile zone/day, complete current card and local saved bytes.
  Changed, ambiguous, malformed, missing or foreign results refuse.
- A saved reference is account-local on this device, using the same private
  card document and exact compare-and-set write/recovery machinery.
  A card may have up to 12 distinct one-off references, each identified by
  its canonical task and occurrence UUIDs and original title/date. No
  second status, task, progress record, notification, Trust, XP or Coins.
  Another card may reference the same one-off by separate deliberate review.
- Open or refresh this section to read only the exact linked Agenda rows.
  A rename, reschedule, manual task completion/undo or archive is shown
  from the current canonical records rather than guessed from the saved
  link label. If a row is absent or readback fails, the status is unknown.
  Original and changed dates/names are distinguishable. A carried-forward
  successor is a different occurrence; it is never silently adopted.
  Historical personal corrections remain separate from the canonical
  occurrence status (the link does not evaluate or settle them).
- Explicit unlink removes only the reference, not the canonical Agenda task.
  Completed cards may read/remove their links; reopen before adding.
  A private card-level project completion never changes the linked tasks.
- Ask X **Show related Agenda tasks for project Teaching portfolio**
  or **What tasks are linked to my exam Networks?**. The exact existing
  card brief uses verified saved bytes and shows a reference count only,
  not a fabricated completed-work count. Choose the exact card and open
  Overview, then expand Related Agenda tasks to perform the status read.
  No paid model, implicit upload, or provider call.

## Data access and security

The existing `chat_saved_task_lookup` RPC retains its account/calendar
guard and exact name/date limits. The new status reader is read-only:
it explicitly filters both existing RLS-protected `tasks` and
`task_occurrences` by the owner and bounded original IDs; no broad
query, service role, migration or changed grant. Readback validates all
identities, ownership, row shape and uniqueness, and a verified current
profile zone and session before and after the reads. Each source is
queried independently; this is a checked status read, not an atomic
multi-table timestamp or proof of actual physical activity. The local
review invalidates on a changed card, profile day/zone, owner, canceled
screen or stale selection. Unsaved search/review participates in the
existing card draft leave guard. Local links are included in the selected
private project-card export under the existing account privacy controls;
no syncing, production changes, or automatic device monitoring.

References:
- [Supabase JavaScript select](https://supabase.com/docs/reference/javascript/select)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Verification

Final exact credential web bundle `index-2b053f743b4dd66e86520dfef070f0a9.js`
SHA-256 `be3012955da034f5e724e26276446a2ba2bcc6ab4755cf87acfc80c239fda694`.
320/390/430px signed-in ordinary card journeys passed exact two same-name
one-off selections, verification before save, stale candidate refusal,
no task/reward writes from linking/search, actual explicit completion,
correct separate status for the other occurrence, cold reload, foreign
response refusal and refresh, historical archived and far-date links,
exact unlink/cancel, and X reference-count review with exact Overview
navigation. 430px also tested a changed saved card in another tab and
different account isolation. An additional 390px run used the real
reviewed one-off editor to rename and move a linked task from 24 to 28
December; the card kept the same reference bytes and showed the current
name/date plus the original link label, without altering its progress.
Actual 320/390/430 screenshots inspected; no mockup.

Full 1,300 core tests / 215 files, 34 notification tests / 3 files,
112 Python fixture/phase tests, both TypeScript checks and syntax/diff
pass. Full local migration-chain PGlite exact-name lookup and direct
selected-ID RLS queries passed: own, archived and far records visible;
foreign rows and anon access refused; no write or reward change.
Android Expo/Hermes export `index-cf21c896dd40f17e675f347b9f224e66.hbc`
SHA-256 `546e83b2b55d8c3aebd80bb9f446eba259eca80366dc609133cded00aad57e16`
passed. The hosted credential workflow and installed planning phase
now cover real linking and explicit removal; installation, hosted CI for
this exact commit, physical-device and owner acceptance remain pending.

No production deployment, main/private preview change or other
repository access. All 62 acceptance groups remain open for full release.

## Return path from Agenda

The same exact private references also appear in **Today → task actions**
and under a related item in **Coming up**. The compact related-card
disclosure is absent for unlinked one-offs and all routines. Duplicate
names cannot match by title: both the task and occurrence IDs plus the
current account must match. If several cards reference the same task,
each has an independent named/numbered choice. Archived or colliding
card IDs are excluded. Selecting an entry verifies the current exact
Agenda row, section, owner, profile day/zone and saved card bytes again;
it opens that card's Overview, not an unrelated card or a mutation
prompt. **Open Agenda** returns to Today or Coming up respectively.
No task checkmark, archive, schedule or project status is changed.

Initial actual browser testing found that navigating to Cards reset the
existing temporary Coming up flag. The corrected implementation retains
the source in card-route state and restores that tab only when returning
to Agenda; leaving the card for Home clears the return. This is a
UI/navigation change only, preserving existing task and card writes.
