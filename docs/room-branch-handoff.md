# LifeQuest room integration handoff

The browser-tested room is reviewed in [PR #4](https://github.com/aaminahhkhan/nag-engine/pull/4). The separate `build/full-vision-integration` branch contains work in progress. Do not replace the reviewed Expo room wholesale with that branch’s earlier versions of the same features.

| Feature | Reviewed app entry point | Reuse and compatibility |
| --- | --- | --- |
| Both room sides | X’s room → Other side of room | Shared character landmarks, current cupboard art, and one movement path. Uses `EXPO_PUBLIC_LIFEQUEST_CONNECTED_ROOM` when enabled for a build, behind existing room access. Does not depend on demo credentials. |
| Rock, Paper, Scissors / Airplane / Puzzle Box | Beside X’s chair / paper on desk / chest on desk | Reuses the integration branch’s game rules. Uses the same per-account `room-activities/v1` record for puzzle dials, rounds, score, and best throw. Unknown fields are preserved. No new coin or trust rules. |
| Tea with X | Kettle on the side table | X brings a small wooden table out from behind the desk. Two anchored cups or two plates stay on its surface; preserves the same shared-moments record. |
| Paper star jar | Tap the jar on the keepsake shelf → Fold a paper star with X | One invited fold per local profile day, in the same jar storage. Natural stars still count and replays still do not. |
| Room controls | Chat, Cupboard, and ⋯; tap objects directly | Optional Show labels reveals names. Both sides reuse one keyboard-accessible menu. The compact layout does not change rewards, sessions, or stored room data. |
| Room furniture | Touch the lantern, curtain edge, windowsill plant, bookcase, or far bench blanket | Reuses the same local furniture state and day rule. The room shows real curtain art and lighting at the wall lantern; older Around controls remain as alternate access. |
| Scavenger hunt | Desk → Start clue hunt | Visit the actual furniture in both rooms. Keep one hunt UI and the existing room hunt storage. |
| Rain sketch / Future letters / Album | Window / Drawer / Keepsake shelf | Window drawing is clipped to four visible panes of the original room art. It uses the same local record; marks remain in the room and are hidden by closed curtains. One UI per feature. The album derives its contents without copying sealed text. Consider migration before retiring any independently circulated draft with a different local storage key. |
| Cupboard | Second room → Open cupboard | Three illustrated object targets. X stays while it is open unless the player asks him to head back. |
 
Further activities should plug into this room rather than add another room shell. Verify reload, loss of storage access, short viewports, and reentry with existing data. This handoff does not enable any production rollout.
