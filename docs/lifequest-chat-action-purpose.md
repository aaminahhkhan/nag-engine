# X Chat: a focused action catalogue

## Why this was needed

The actual parent `d9ba08b9` 320px running browser showed one long, undifferentiated action list. The Study category contained 43 live actions. A user who wanted recall, a deadline, a learning path or a saved reference had to scan an unrelated scroll list or know the exact search words. This is particularly relevant to the owner's December 24–25 feedback: a screen should have a clear purpose, visual hierarchy and varied but cohesive color.

These are **actual screenshots of the exported review build**, using fictional browser data, not generated concepts or the owner's records. No changes to X Room art or player progression.

| Before: one long Study list | After: organized Study actions | After: revision only |
|---|---|---|
| ![Parent 320px study actions](evidence/chat-action-purpose-320/before-study.png) | ![Candidate 320px study overview](evidence/chat-action-purpose-320/after-study.png) | ![Candidate 320px revision filter](evidence/chat-action-purpose-320/after-revision-only.png) |

## Behavior and boundaries

- Every existing action remains the same real action callback, with the same conditional availability, private handoffs, permissions and review requirements. The existing five categories remain keyboard-accessible.
- Each action is given an authored purpose. For example, Study has Study & focus, Exams & projects, Revision & recall, Learning & teaching, and Progress & evidence. Counts come only from the actual available action objects. The first section is visible without an extra intro or decorative card. Sections have meaningful colors; labels and counts carry the meaning independently of color.
- “Browse by purpose” shows an optional compact chooser and then only that section. “All” restores the full catalogue. Global search still searches the full actual catalogue, even when a section is selected; clearing search returns to that selected section. Choosing another category resets the filter. A keyboard user returns to the filter control after selection.
- Filtering is ephemeral UI state, not an account record. Selecting a purpose, searching and browsing do not send a chat message, mark something done, create a task, make a model request or award anything. The existing composer draft, saved review and conversational scroll remain independent. Actual action selection still reaches the original route/confirmation.
- Unknown future classifications remain discoverable in “More actions” instead of disappearing. No new API/dependency or data migration.

## Test evidence

- Parent synthetic actual running catalogue: Today 19, Tasks 20, Study 43, Check-ins 6, X & me 13 with local-model options enabled (101 offered actions). Candidate exactly preserves those counts at 320/390/430 and verifies every section is unique and no current action is unclassified.
- Genuine fictional HTTP credentials at all three widths: 19/20/43/6/10 (98 actions with local AI off), exact filtered subsets, global search and clearing, task-template confirmation without replacing unsent text, actual private written memories route and return, unchanged zero Coins, no business mutation or external request.
- The existing broader quick-actions test retains keyboard category and Escape handling, actual task/review/game/memory and local-model prompt, preserved queue/drafts, and exact conversation reading-position behavior. New assertions cover the section filter, focus, counts and no action execution.
- Added an actual installed-Android filter and unsent-text journey to the existing chat-tools phase without removing any original scenario. Android installation and actual owner device acceptance remain pending at this checkpoint.

Further final build, regression and hosted results are recorded in the continuation register. This small UI correction is not a claim that all 62 acceptance groups are release-complete.

### Exact final local builds

- Authenticated fictional web bundle SHA-256: `10280b043e05782a8dc6b5e3d2d2e0aa062444c031b20b50243652f2bc3e37a8`.
- Signed-in synthetic web bundle SHA-256: `f3d3c16025fec12b19ac09fb2c74a1356abc17ad2a3a67e0a50cad738b69cdb7`.
- Isolated signed-in QA Android Hermes export SHA-256: `421642257ce4df17c4f891f61b3d760da25376dcf842608257f84934e7db3eda` (build/export, not installed proof).
- 1,506 core tests in 258 files, 41 notification tests, 161 Python fixture/partition tests, both TypeScript checks, JS/Python syntax and diff checks passed. Added only credential group 127; first 126 definitions unchanged, previous manifest SHA-256 `f4f644dbed4acc3b411b9855964ab88d4f1780d796184c93c100ec711d0e54df`, current `b8edca30acfa05d7d884a26a9f7ecdb90bfbc26a52d624168f76a28453e10194`. Shard plan passed.
- Actual screenshot review covered 320/390/430. Earned Plum Glow, Indigo Moon, Rainy Teal and base Blue Hour all passed actual contrast checks for purpose caption/value/headers and reset, category semantic colors, and the original purchased/equipped theme flows. Visible screenshot crop is actual running app, not a design mockup.

**24 final running browser-width journeys PASS:** 3 genuine credential action-purpose, 15 synthetic quick actions/task batch/routine edit/private care/local AI settings, 6 actual earned-theme and paid-style flows, each at 320/390/430. The earlier three candidate quick-action journeys also passed before the exact inventory-count assertions were added; not double-counted. Actual before/after 320px Study screenshots included above, with additional credential and palette screenshots manually inspected. Hosted native new filter verification and physical-owner acceptance remain pending.
