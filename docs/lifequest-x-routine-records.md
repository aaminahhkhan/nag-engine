# X opens the exact saved routine calendar and history

30 December 2026 — canonical review lane, parent f8686331 (includes the separate earlier-notes drawer change).

## User journey

- “Show routine calendar for Birch schedule habit for the next 14 days” opens the existing routine schedule reader, on that exact routine and date window. “Show history of my routine … for the last 7 days” opens saved history. The reader can switch between records, 7/14/30-day windows, and return to the same X conversation.
- Duplicate names show recognizable start date, repeat days, time, duration, effort and importance. Indistinguishable or invalid records refuse rather than guessing. Unsupported periods clarify. Quick actions explain the same commands.
- The complete active owner-scoped list is bounded at 500 (501 fails closed); exact routine membership/revision/profile is verified against local and live data before opening. Foreign, stale, partial or invalid records refuse. A waiting screen now allows entry while signup/account-switch hydration completes; no data query starts until the calendar snapshot is ready.
- No model, new storage, automatic task creation, completion, rewards, plan mutation or alert. Historical and upcoming records are still the ordinary exact routine reader's existing records.

## Actual before/after and verification

Before: actual authenticated 320px browser on hosted artifact 18226430736 (tree identical to acab0498, archive SHA256 ccde6af4c4cf2c9c0b8469fa898dfe34352bf9da76c81dd01cac589235613a99) gave generic clarification to the named routine question. After: actual 320 choices/unique selection and missing result, 390 peer-owner stale refusal and retry/history, 430 upcoming saved exception and second-owner absence. All three final credential journeys pass including account-switch initial readiness.

Final exact source: 18 genuine credential phone-width journeys (routine calendar, routine schedule, routine history, journal day/period, routine stop, auth); 15 adjacent synthetic journeys (journal, routine edit, quick tools, week, task batch), all at 320/390/430. Separate parent drawer close-up ran at four viewport sizes including rotated and accessibility actions, all pass. Total 37 distinct journeys. 1,434 core tests, 37 notification tests, 132 Python fixture tests, both TypeScript checks, JS/Python syntax pass. The deliberately failing synthetic harness fixture in the Python log is expected; aggregate 132 tests OK. 103 credential groups authored. Exact exports SHA256:
- credential web d20806ef23b5ddcd2b077f78bce719c4513cbf18d8c6c22b3149cfed127870b0
- ordinary web a51db98ffed9b460907089a22c6bee16e5636413c01edff42f8c93bbd7c4dbdb
- offline internal web 8212391e2ea099b778a6400a5dd30c8077144cf7b8640bcbcfb44a7fdcb855a5
- Android Hermes a6d5f8c2f8e9c5eaf550970b482e1ad3a9a89a351d3725b8dd77c9bae125cfd0

## Observed installed-harness corrections

- Job 163132862352, artifact 18227049449: actual evidence date displayed UTC; XML element string representation was not visible text. Assert exact text attribute suffix at both sites.
- Job 163132862353, artifact 18227231864: actual Journal retained newest 24–30 Dec when test sought 18 Dec. Wait exact newest range; tap earlier; only if still verifiably newest retry once, require exact older range and original count/record assertions. Active-window tap is now idempotent so it won't reset another selected day; browser reproduces and verifies no extra fetch.
- Job 163149549453, artifact 18227009890: Android DocumentsUI returned to Downloads from a nested directory after one Back, not the app. Existing bounded cancellation helper now waits for exact worksheet or plan-copy screen, only backs while DocumentsUI is actually visible; fixture proves nested folder -> Downloads -> app. Original no-file-saved and saved-folder bytes assertions remain.
- Previous 6ae hosted rotated envelope assertion is the separate room lane; its successor f868 passed four local room viewport journeys. Previous 6c integration and 9b/ acab planner hosted passes are historical, not the new build's installed evidence.

New hosted CI, installed Android and physical owner acceptance remain pending; no new live preview or release claimed. All 62 acceptance groups remain open. Main, private preview, production data and other repositories untouched.
