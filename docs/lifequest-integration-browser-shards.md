# Full integration browser test gate — 26 December 2026

## Defect and fix

The single X Room Integration Checks job ran all core, SQL, offline room and
signed-in browser checks sequentially. Previous exact run 51957751711 reached
the forty-minute job limit during the paid-style journeys. Cancellation was not
a pass, and the remaining signed-in checks did not have verification.

The review candidate now keeps the existing core, all 67 isolated PostgreSQL
commands, notification/provider checks and offline room/browser tests in an
independent job. A separate build job packages one synthetic signed-in Expo web
export in a tarball, records its SHA-256 and exact workflow checkout commit, and
uploads it. Eight independent browser jobs validate the same archive and
checkout before extracting or running tests. The manifest contains all 131
previous signed-in scripts exactly once, in their original order and with the
same 180-second timeouts (cross-device Settings 270 seconds). Round-robin
assignment yields 16–17 scripts per shard. Each failed or timed-out script
still records its result and the remaining scripts run. Screenshots, server log,
provenance and complete TSV results are retained per shard.

The existing required `check` job requires every dependency to succeed and
rejects a missing, failed, duplicate, misplaced or differently sourced report.
It verifies the archive hash and all 131 exact PASS rows, not just job status.
No tracked acceptance group or test assertion was removed. The separate
credential sign-in and installed Android workflows are unchanged.

Future signed-in synthetic journeys belong in
`apps/mobile/tests/integrationBrowserManifest.json` with their explicit timeout.
Keep room-only offline journeys in the original core-and-offline steps.
If the manifest changes shard count, update the matrix to match; local contract
tests and the aggregate must both succeed.

## Local verification (no production delivery)

- YAML parsed; original base test steps byte-identical; all 131 original test
  names, order and per-script timeouts compared against HEAD before the change.
- Nine runner/aggregate contract tests passed, including missing, duplicate,
  failed, wrong-shard, stale digest/commit and continuation after injected timeout.
- Exact combined candidate before CI-only changes: 01c745fbd9d8d9b11ed22f99009b4c0904a5b685.
  Exported archive SHA-256 fdee94f956a906aba53d47e15794ad2d35429b9ad7e4d7b22d6316ab7d719e8a;
  extracted payload compared byte-for-byte against original export.
  Web bundle index-2e22768655582b9546ffc00114ecd853.js SHA-256
  5d152167de36d0a43ea1344e26137d44ede1e520a8eb4e2e0aba44b67edb1a75.
- Six actual browser journeys on the extracted archive: focused Home
  (12 reachable app routes and task complete/undo) and Later Agenda
  (pagination, exceptions, stale results, owner/calendar switching,
  exact-date selection, no writes), each at 320/390/430px PASS.

Hosted full sharded integration runs are pending; do not claim the whole app or
all 62 acceptance groups are finished. Physical-device and owner visual
acceptance still separate. No main, private preview or production change.
