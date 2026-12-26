# Account-scoped X event history

Before this change the mobile app used one installation-wide offline queue. A queued task title or X interaction could survive a failed send, then be sent after a different person signed in. The canonical server logger derived ownership from the current token, not the account that created that event.

## New behavior
- Every event capture receives its signed-in user ID from its own shell or action. No anonymous/guest actions enter the authenticated event log. The per-owner queue holds the original client event ID until a valid receipt.
- A local session comparison prevents sending the previous owner's queued data while another account is active. A new security-invoker RPC independently compares the expected owner to `auth.uid()` before invoking the existing canonical logger; the original ownership and idempotency rules remain in effect. The new client does not use the old bare logger.
- A failed or unconfirmed receipt leaves the original event queued; one user's events do not block another. Unreadable account queue bytes are not overwritten. Old unowned installation-level bytes are not read, uploaded, relabeled or deleted; they cannot safely be assigned to anyone. Account deletion and explicit local cleanup remain separate gates.
- Task creation is confirmed by the canonical task RPC; failure to write an optional local activity event does not make an already-created task look unsaved.
- The migration must be applied before this app build is deployed. Nothing in the production database or old preview was changed here.

## Tested
- Core FIFO, idempotency, account separation, failure/reload, and corrupt storage tests.
- Isolated PostgreSQL runtime executed the canonical dated logger and its allowlist plus the new wrapper: anonymous, mismatched owner, invalid event rejection, exact duplicate receipt, two independent owners with same client ID, and own-only row reads.
- Synthetic real Chromium sign-out/sign-in through the actual Settings and Auth screens: A's offline event remains during B's session; B's own event uploads, A's uploads only on return using its original ID; unknown old bytes remain untouched and malformed A queue is preserved despite navigation. Browser route fixtures are not live account data.
- Combined browser regression: task-review journey at 320, 390, 430px, offline guest partial import, Blue Hour Home/Agenda/Settings/memory/gifts at 360, 390, 430px.

Real signed-in backend deployment, physical-device verification, all old client installations, deletion and retained legacy cleanup are not claimed complete.
