# Cross-device memory: consent rules under test

**Status:** Policy and synthetic tests only. The app still saves notes on this device. No server, new permissions, account uploads, or app changes are enabled by this work.

- Keep sync off by default, independent of “Let X use this note in chat.” Enabling sync does not send existing notes. Show the specific notes before the first upload and before adding anything else. No chat transcripts, folder information, filenames, or file contents are synced here.
- On a second device, show the agreed saved notes only after the same account authenticates. The service must identify the owner from the verified login, never an owner supplied by the client. Use an isolated test database and test two accounts before adding a real integration.
- Review changes before saving and use a server revision to apply them in one transaction. If another device edited or removed a note, reject the stale change. Do not auto-merge or retry by substituting a newer revision; show what changed and require review again.
- Honor removals and sync revocation even if devices have been offline. Turning sync off keeps local notes on this device but erases the cloud copy; show “pending” if the server has not confirmed the erase. Invalidate all prior drafts. On reconnect, discard synced copies that were forgotten or revoked elsewhere. Never promise immediate removal from a disconnected device.
- Expired notes cannot appear in new sync reads. A real backend also needs a purge policy for expired rows. Don’t put note text in logs, analytics, or notification previews.

The isolated policy checks explicit opt-in, account boundaries, revocation, stale writes, deletion and expiry. It does not replace an authenticated integration or physical-device testing.
