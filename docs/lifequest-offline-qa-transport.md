# Offline integration QA: one verified loopback server

**Actual hosted result:** prior exact `54df751` integration run 52548231270 timed out in the rotated-airplane approach. The newer sibling `8c4b810` run 52551435539 passed the room rotation and later room tests, as well as all eight signed-in browser shards, but the required core-and-offline job 162594543644 then stopped at the Android-shaped pending-alert visual fixture. This was a transport/configuration failure, not an observed product failure: the offline suite launched its server at 127.0.0.1:8765, while that one newly added script defaulted to port 8766 (used by the separate signed-in browser suite). The failure was a real connection refusal before any fixture rendered.

**Correction:** the offline workflow now exports the URL of its actual single loopback server for every script, checks readiness before the first test, and archives the pending-alert screenshots under the existing offline artifact directory. A regression test in `integrationBrowserPhaseTest.py` verifies the launched port matches the shared URL, that it precedes the browser commands, and any explicit overrides agree. All existing browser scenarios and assertions remain in the workflow; the signed-in transport and product code are unchanged.

## Exact isolated QA

Current tested product parent `db225f789a56222e0bb0070a664d4072a0dbe3b5`. Offline fixture export matches the workflow's .invalid backend, internal-preview and explicit test-mode environment. Web bundle SHA-256 `4fce195aaac1627cb9423bdca97c220b41e56ad97e6ab714b1dd8923ca51aaf5`. All data are fictional, no production requests.

- Reproduced the old command with only port 8765 listening: exit 1, `ERR_CONNECTION_REFUSED ...:8766/?fixture=phone-queue-review`.
- Same exact export, shared `LIFEQUEST_QA_URL=http://127.0.0.1:8765/`: Android-shaped pending queue 320/390/430 (verified types/times, pause mismatch, stale/empty/error, owner change, expiry, no network) passed, as did the four onboarding widths, three study-card QA widths, three deadline-review widths, and three planner-reminder widths. All 16 targeted journeys passed; downstream tests are not skipped.
- All 116 Python fixture/partition tests (including ten integration harness tests), YAML validation and diff whitespace passed. No production data, app behavior, release branch or private preview changed.
- Full offline workflow step is being rerun on the exact export; exact hosted aggregate, signed-in Android and physical-owner release acceptance remain pending.
