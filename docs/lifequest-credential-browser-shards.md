# Genuine credential browser release gate — 29 December 2026

## Observed blockers

Exact 54df751-era signed-in workflow 52548231318:

- Web job 162583420727 began 16:06:54 UTC and stopped around 16:31:26
  at the Agenda missing-estimate scenario (37th independent group).
  Its actual rendered summary was **Open · Needs details** with the
  one saved pending River task, but the old test expected the standalone
  label **Needs details**. The browser assertion was corrected in the
  previous searchable Help checkpoint; that earlier failure is not a
  reason to change production UI or weaken its save/cancel assertions.
  Forty-six later independent credential groups did not execute in that
  old run. The accumulated 83-group serial job also had a 45-minute total
  limit; one early failure or timeout could prevent many required tests
  from yielding evidence.
- Installed Android account job 162629470597 (same workflow) stopped
  at the identical stale assertion. The actual failure screenshot and
  hierarchy in artifact 18165884781 show the real **Open · Needs details**,
  **Showing 1 of 1 tasks** and unchecked River private task, with zero
  Coins/XP. The downloaded archive SHA-256 matched the hosted log:
  `fb36a8dcf54e543ddbe583e03a5dc85c5e77890edcb003e23a64bfa15abbbccf`.
  The updated native test requires that composite summary,
  count, both actually checked radio filters after opening the existing
  filter controls, and the original unchecked task. It then runs all
  original exact 18-minute edit/cancel/cold-restart/no-reward checks.
  This corrects the test's expected label; it is not a claim that the
  previous installed account stage passed.

## Single exact credential export and independent groups

The previous `web` job built one genuine-credential Expo export and
ran 83 named Bash groups sequentially. All **83** original groups
(including 98 static script references, the five explicit real-clock
reaction scenarios, and intentional repeated auth tests) are transferred
to `apps/mobile/tests/credentialBrowserManifest.json`. The manifest's
`lines` arrays reconstruct the original multiline Bash **exactly**; every
per-group environment key/value, fixture start/stop, independent
credentials, special clock, existing test name and assertion is retained.
The parsed original 83-step list and reconstructed manifest were
compared for exact equality against parent `9438ac8`. Normalized original
step digest SHA-256:
`d440ad3221b925d47d186ed81203a6fd154a279eedd415b6f57b122d40`.
The three Android job definitions and credential build environment are
unchanged.

- `web-build` builds once with the existing loopback credential fixture
  URL/key, TEST_MODE=0, approved fictional recovery route and signed-in
  QA build variant. It uploads a tar archive, archive SHA-256 and exact
  checkout commit. No real service or account.
- Four `web-phase` jobs verify and extract the same archive and run each
  assigned group independently. Assignment is deterministic by invocation
  weight, not a promise of identical elapsed time (the three-width
  multi-script groups stay intact). Group counts: 17, 18, 24 and 24;
  weights 75, 75, 73 and 74. Each fixture group has its existing shell
  traps plus a dedicated process session and bounded timeout; failures
  record a non-PASS outcome and continue with the remaining independent
  groups rather than turning a partial run into a pass. All existing
  real-credential tests use only Playwright, standard modules and two
  checked-in navigation helpers, with Python's standard-library fixture;
  the phases reuse the existing isolated browser tool install, without
  redundantly installing or exporting the whole mobile app four times.
- Each phase retains original fictional screenshots/logs and an exact
  commit/archive/manifest/shard identity plus a complete named TSV result
  file. The required check name **web** is preserved as an aggregate:
  both the export and all four jobs must succeed, the archive bytes and
  manifest digest must match, and every named group must have one
  exact PASS in its assigned phase. Missing, failed, duplicate, extra,
  reordered or foreign-revision reports fail the aggregate. Nothing is
  downgraded to a warning or skipped test.
- The older long serial run's first 36 elapsed group times total
  roughly 23 minutes before its failed estimate check. The new groups
  reduce the amount of work blocked by one failure and let CI run
  independently when runners are available. Hosted runtime is not yet
  measured; avoid promising a fourfold wall-clock speedup.

### Maintenance

When adding a genuine credential browser journey, append its original
Bash block and private fixture environment to
`apps/mobile/tests/credentialBrowserManifest.json` using the next
`credential-NNN` ID (do not add a new serial web workflow step).
Keep within-group fixture dependencies together. Validate via
`python3 apps/mobile/tests/credentialBrowserPhaseTest.py`; inspect
assignments with `python3 apps/mobile/tests/credentialBrowserPhase.py plan`.
If the shard count changes, keep the workflow matrix and aggregate in
agreement. Synthetic browser integration remains a separate existing
manifest and gate; installed Android has its own independent phases.

## Local evidence and boundaries

Actual native hierarchy bounds confirm the summary and count are visible,
not hidden or clipped nodes, and the task checkbox is unchecked.

Local genuine credential web export: JS
`index-53c527ae832eb238389740033a37b135.js`, SHA-256
`1b532b78e0e08247104109240b0dde52b1f8459328b3b0dedb50da6f0fb70cd1`,
byte-identical to the previous calendar-safe app checkpoint.
The local exported archive SHA-256
`9b7c449e7f3cded8c8ae3eb13a8689088877625b86acc10dfaf0a6921e7b3dee`
was hashed, extracted and compared byte-for-byte with its source. The
local code/harness candidate was `63cb09fb25c4d92c9e6eca63230c9c734a5da46a`
before documentation and the additional aggregate contract test; the
app source is unchanged in this quality-gate checkpoint. Hosted jobs
will build/attest their own exact checkout. The prior failure is from
a real installed emulator artifact; this cloud host lacks local KVM/adb
so installed rerun is still pending. No main, production, private preview,
real data or paid service changed.

The new nine credential runner contract tests passed, including actual
local process timeout/isolated environment, archive-byte tamper,
foreign manifest/commit, exact complete mocked 83-group coverage,
missing/failed/duplicate/reordered receipts and continuation after a
failed group. Mocked receipts are used only in contract unit tests,
not as browser acceptance. All 126 Python fixture/partition/runner
tests, 1,361 core tests / 228 files, 37 notification tests / 3 files,
both TypeScript checks and all 83 Bash syntax checks passed.
The original and new workflow YAML parsed; exact conversion comparison
also verified unchanged native job definitions and unchanged credential
build env. The local app web SHA matched the previous already-tested
app bytes. Previous calendar checkpoint ledger and Android build passed;
the full new installed account rerun remains necessary.

**Actual complete local shard 0 passed.** All 17 original groups, with
a planning weight of 75 (not an assertion about exact invocation count), ran through the new
runner against the extracted archive in approximately **14 minutes
5 seconds** on the cloud test computer. This included the original grouped multi-account sign-in/memory
management flow, exact calendar rollover, whole-day staged planning, mixed tasks/cards, AM/PM
clarification, real Agenda estimate repair, reviewed learning and
related tasks, contextual X, three-day recovery, file evidence, single
protected-date cancel/restore, named chapter revision/recall, prayer
alert consent, realistic free-time selection and promise/memory.

Each of 17 exact real group receipts and the provenance identity matched
its assigned partition. The aggregate was intentionally run against
only that real shard's reports and correctly rejected the three missing
shards; no nonexecuted group was marked PASS. The separate mock-contract
coverage test exercised the full 83-group aggregate. Actual browser
estimate repair passed 320/390/430 including both filters, cancel,
exact 18-minute receipt and cold readback with zero rewards; inspected
the genuine 390px repaired-plan screenshot. The installed Android
counterpart's new test assertion still needs the hosted run.

Selected group 069 (isolated password recovery) also ran through the
same group executor and exact archive at all three real credential phone
widths: verified fictional request/link, old-password rejection/new
sign-in, preserved other account and no business writes. Its manifest
fixture flag remained exact even with a deliberately stale ambient
calendar flag supplied to the local runner. Real provider email and
deployment are not exercised.

Selected group 009 (real-clock gift and X reactions) also passed all
five original independent scenarios through the new executor, with the
stale ambient fixed clock deliberately present and correctly removed:
daily gift single receipt/cold reload/account isolation; late-task
pattern and cross-rule duplicate protection; early and on-time task
marks; D5 quick-checkmark receipt/undo; F4 actual 30-second poke break
and two genuine task checks separated by at least two real minutes,
one calm return claim, cold duplicate refusal, undo, no extra reward
and isolated owner. The actual local total was **19 original groups
passed** (one complete 17-group shard plus two independent groups from
another shard). The other 64 groups are not claimed as rerun locally;
the hosted aggregate must execute all 83 against its own exact export.
