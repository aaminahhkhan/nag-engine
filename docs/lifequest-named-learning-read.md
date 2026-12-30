# Read the exact saved learning path from X

## Observed gap

On the actual credential web export of 5a3e837d, a fictional signed-in owner created a project named Kotlin course and authored a two-step learning roadmap (Arrays, then Lists). At 320 px, sending “Show my learning progress for Kotlin course” returned the generic “I didn’t quite get that” reply; it did not open the saved path. The original unqualified learning-progress answer could also silently truncate at four paths and read an unverified snapshot.

## Implemented behavior

- X Chat recognizes explicit “Show my learning path for [exact project]”, “Show my learning progress for [exact project]”, and “What should I learn next for [exact project]”. Quick actions → Study or action search provides the same entry. The user chooses the project name; no suggestion or target is invented.
- The saved project library is verified against its actual local account storage before offering a choice and again immediately before navigation. Owner, active route, current profile day/timezone, live path snapshot, unrelated outstanding reviews and save readiness are guarded. A stale peer edit or lost verification refuses the old navigation.
- One exact match opens the existing ordinary Plan section with Learning path expanded; its existing prerequisites, completion/undo, targets and estimates remain authoritative. Distinct same-name projects are shown by deadline, even when one has an empty roadmap. Indistinguishable identities, damaged/future-dated completion, duplicate IDs and over-eight matches fail closed. Archived/completed projects are not offered as active learning.
- The focused selector uses paper, blue information surfaces, sage progress, a berry primary action and muted close. It shows the real checked/ready/waiting counts and explicit empty path; the direct return goes back to Chat. No task, alarm, checkmark, external model request or reward is added. Named result details are displayed in the live choice panel rather than copied into an extra persistent chat result.
- Existing unqualified next/progress answers now verify the saved local snapshot and flag future-dated completion; incomplete list disclosure explicitly says how many more paths exist. Existing dated roadmap target and task-draft intents remain separate.

## Test evidence

Actual credential browser regression authors the roadmap in the ordinary UI, opens the named request, verifies counts and ordinary ready/waiting state, returns to Chat, refuses a missing name and checks the unqualified progress response. 320 includes search discovery and a full 44px target; 390 creates another actual same-named project on a separate deadline and opens its empty path without changing either saved record; 430 exercises an actual independent same-owner peer edit, refuses the old choice, and proves another real credential owner has no path. Account-owned serialized bytes are unchanged by the read; no business mutations or external requests.

Baseline 320 screenshot: `before-shots/before-320.png`. Final exact screenshots: `exact-shots/discovery/named-review-320.png`, `exact-shots/signedInLearningReadBrowserSmoke/{duplicate-390.png,named-review-430.png,ready-320.png,ready-390.png,ready-430.png}`. Actual choice screenshots visually inspected at all three widths. Final export also contains the concurrent, disjoint 99d879ed drawer landscape correction, and canonical room tests cover its actual rendered controls.

Exact distinct bundles:
- Credential web SHA256 `41bae775b421c4998f2aa1c707471895bfe9261d016b2d91cb39df6ae1ca3e44`
- Ordinary synthetic web SHA256 `6a086a281d9f5b5baefe6818a05f6f200203de99b72ae5da83e7a0c67dc866f4`
- Offline/internal web SHA256 `4711dba2f575ea3d36659443497eccea255c34c78388797fc168ec0df87bb1e8`
- Android Hermes SHA256 `16559b89a892ef2e6667b5bbf370c7294d2ab2ab792a2bf89adf488f5e27738d`

Native credential learning sequence includes actual authored Cedar roadmap, named chooser, exact ready/waiting ordinary path, back to Chat and unchanged Coins; installed result is pending. Physical-owner acceptance, all 62 full feature groups, deployed auth and release verification remain open. No main, private preview, production or other repository changed.

Final exact regression: 29 distinct browser viewport journeys (12 true credential: named learning read, dated targets including actual clock-transition fixture, learning completion/undo and dated learning schedule; 12 adjacent synthetic: learning path, quick actions, roadmap editor, task draft; five room viewport journeys including the distinct 640×320 landscape path), plus one 320 quick-action discovery repeat. All passed. 1,438 core tests in 247 files, 37 notification tests, 132 Python fixture/partition tests, both TypeScript checks, JS/Python syntax and diff whitespace checks passed. The credential manifest preserves all 104 previous groups and adds 105. Native installed execution is not implied by the Hermes export.
