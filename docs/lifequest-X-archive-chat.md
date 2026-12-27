# X chat — reviewed archive and restore

27 December 2026 · review branch only · acceptance groups 15, 22, 39, 62; issue #7 remains open.

## User journey

- "Show my archived cards" or "What archived exams do I have?" opens an owner-scoped, paginated read-only list of saved cards. A named archived project or exam can open its original read-only detail.
- "Archive project Studio" or "Restore archived exam Networks" matches the exact kind, title and current archive state in the verified private card document. If two cards share the name, X shows their saved dates and authored next steps, with one explicit selected-card review action. No plain "yes", bulk request, AI completion or chat line can mutate the stored work.
- The canonical Cards review repeats the exact card and effects. Cancel does nothing; confirmation uses existing guarded archive/restore storage. X posts a truthful result only after the save succeeds. Archiving preserves the original notes, progress, completed history and authored pending sessions while excluding unfinished work from active planning. Restoring does not re-enable old pending clocks or alerts.
- Keyboard selection supports arrow keys, Home/End and Space/Enter; controls remain touch-sized at phone widths. No zero-study counts on ordinary project cards.
- The five-minute review expires with clock/day/zone/owner changes or a changed underlying document. Same-owner peer writes, stale snapshots, account switches, unresolved focus timers and unavailable signed-in state refuse mutation. No remote AI or production data access.

## Integration defect reproduced and corrected

Previous exact commit de1fadcce206b1ef3f07ac9b866ecee0a29019d1 integration run 52057981565, job 160964154630, failed its Blue Hour Agenda round trip at the exact assertion awaiting "Open card: NCST sample exam". All eight synthetic signed-in shards passed. Replayed the original offline web artifact 17954898740: the same assertion timed out. The preview harness supplied its fictional cards in the active field but inherited an unrelated empty allCards field after the archive-library change. The fix exposes the two views of its own fictional document with the same pure archive/active merge rules, scoped verification and guarded fixture writes. It does not alter the real card owner storage or relax the browser assertion. The previous exact test now reaches the actual card and returns to Agenda.

## Installed Android evidence of the prior archive build

Exact de1fadc signed-in run 52057981559: reminders job 160966401012 and evidence job 160966401055 completed successfully. Artifact 17956395436 contains actual alarm dumps. Before archiving: origWhen 1798348800000 and 1798349460000 for the isolated authqa package. After archive and after restore only 1798349460000 remains. Independent alert preserved; old pending alert not re-registered. Artifact 17956371736 includes actual archived-card UI and retained authored note; the evidence log confirms original progress preserved through cold restoration. No physical owner-device acceptance is claimed.

## Validation and release boundary

- Core 973 / 174 files, notifications 33 / 3 files, 80 Python contract tests. Core and mobile TypeScript, JS/Python syntax, workflow YAML and bash syntax, git diff check passed.
- Final credential bundle `index-7a612f229c77a5f469d44c1bd894aa9c.js` SHA256 `dadc58c5df9977e5d58ab87e6b58d570fa81c627bb8cf0dc65d6b2ec9f4b10bc`: three actual login/browser archive commands and three manual archive journeys across 320/390/430. Test authors same-name cards, chooses exact second with keyboard and touch, rejects yes-only and bulk actions, checks cancel and confirmed writes, list/detail, returns to chat, exact restore and truthful saved reply, genuine peer change, reload and distinct account. Manual archive regression verifies completed history, independent card and future alert preferences.
- Final synthetic signed-in bundle `index-42a24956587fefba51097031f84be533.js` SHA256 `9bf160c58a747e6fb21ea96a416fca54a47bd82de56fd3dee4dfd0a5da34ef22`: chat quick tools, project briefs, reviewed deadline changes and project library each PASS at 320/390/430 (12).
- Final offline fixture bundle `index-aa99ed292e748a975b4730b07e6996d7.js` SHA256 `4000d0d4751ee0ca83f947906a3d9855d6aa205c822b09047ee6d8189e141775`: Agenda appearance full round trip (320/360/390/430), planner-reminder review, study-card QA and deadline review (each 320/390/430); all 13 cases passed, including original exact NCST sample exam assertion. No relaxation.
- New hosted signed-in browser workflow exercises typed archive commands at three widths and installed Android evidence phase includes typed review, read-only archived list and actual restored reply. New native path not yet verified. All 62 groups remain open pending whole-app/owner acceptance. Main, private preview and production remain unchanged.
- Same final credential bundle also passed all three local chat history journeys, including exact search/filter/pagination, cancellation/deletion, retained draft/live messages, cold reload, peer refusal and owner isolation. Total final candidate browser evidence: 9 credential + 12 synthetic signed-in + 13 offline = 34 actual phone-sized journeys.
