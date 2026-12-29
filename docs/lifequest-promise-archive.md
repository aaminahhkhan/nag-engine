# Keep long-running promises reachable and saved history browseable

## Reproduced gap
The normal signed-in client requested only the newest 50 promise rows, regardless of status. A user with dozens of completed/ended promises could lose every older active vow from the ordinary **Promises** screen, despite the canonical backend counting them as active. Past also had no path past the initial cap.

The isolated fictional `promise-archive@example.invalid` owner has four active promises created before 76 newer ended promises and one additional older ended vow. This deliberately places all four active IDs outside the former newest-50 limit. Four past records share each creation timestamp, testing the stable keyset boundary.

## Implemented behavior
- Read up to 51 recent rows, scoped to the authenticated owner and sorted by creation instant then ID. The 51st lookahead proves possible older history. Only when this bounded read overflows, separately read all active rows (cap 100; excess, malformed, foreign or invalid responses fail closed). The old active rows retain actual results and the canonical exact-vow review path. No new promise, trust, XP or coin behavior.
- The normal Past tab has a ten-card navigator, explicit loaded vs fully exhausted counts, and saved creation/end dates in the profile zone. Removed the irrelevant promise-slot quota from Past and the wrapping loaded count in the narrow tab. A person can browse newer and older records without mounting every history card.
- Pages within the current snapshot need no query. At its edge, another explicit read requests no more than 21 past records (20 plus lookahead), using immutable timestamp/UUID keyset order, not offset pagination. The exact six-digit PostgreSQL fractional timestamp is preserved. Owner/session and profile-calendar boundary checks, monotonic/duplicate validation and local retry keep a bad response from entering the archive. No private data is uploaded or written. Query uses the existing owner-only RLS and status index; no schema or production changes.
- A failed active read no longer presents a false empty list. It shows an explicit retry, not stale active actions. Existing correction/end/result panels remain on the actual promise, with their existing canonical guards. Switching owner clears the archive.

## Verification
Actual signed-in fictional-account browser at 320, 390, and 430px: four oldest active vows recovered; exactly 77 distinct past records across eight compact pages; no network requests for cached navigation; only two successful bounded archive reads; foreign active response at 320 and foreign older-page response at 430 refused then exact retry; original history opened; one explicit old vow check-in at 390 recorded exactly once and survived cold navigation; other account at 430 saw no archived rows. Read-only pagination, correction panels, and storage are not rewarded. Real narrow screenshots inspected; the first candidate had a wrapped Past tab and crowded quota, now removed. No app/owner visual acceptance claim.

Final bundles: actual credential web `2fa97bebf62cd00b482fc4da5ee41a0d4d26a882a4ed996e60957ceaae6cf279`; synthetic signed-in web `a22279eb754c46e2c140a3f0e075628df0c8b86fa1c51ec8ce54eda677586e81`; Android Hermes `044292815998ce0c61bb4a1f065c8cd56c99957ae9f85595a1ea6527d2597195`.
- Credential manifest group 088 added, previous 87 unchanged. Existing actual SDK credential promise-progress checks also passed three widths. Fifteen adjacent synthetic journeys (promise history, reviewed creation, historical one-off, repeating/weekly correction and proof, each at 320/390/430px) passed, for 21 exact final browser journeys.
- 1,372 core tests in 230 files; 37 notification tests in three files; 126 Python tests and nine credential partition contracts; both TS checks; all 88 groups' Bash syntax, JS/Python syntax and diff checks.
- The existing native named-progress scenario now uses the larger isolated owner and checks both Past pages and Active (4), preserving the existing seven-day, original/corrected and exact historical-result assertions. Android export passed; installed/physical and hosted exact head still pending.

This contributes to issue #7 item 48, 60, 61 and 62 and register groups 29–31. All 62 full acceptance groups remain open for actual release/owner/device sign-off.
