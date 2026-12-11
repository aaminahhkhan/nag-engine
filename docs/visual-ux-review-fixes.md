# LifeQuest visual review: fixes and retest

Source: [LifeQuest Visual and UX Review](https://github.com/aaminahhkhan/nag-engine/blob/review/lifequest-ux-report/docs/lifequest-visual-ux-review.pdf). This change does not merge that report branch or update the hosted preview.

| PDF page | Change and live retest |
| --- | --- |
| 2, 5 | Redraw the drawer on one consistent projection so its face and sides share the desk perspective and the letter lies on the floor of the tray. Reuse the original cupboard door wood in a fixed-hinge swing. Open the empty drawer, return a note unread and reopen the drawer, then tap the note in the tray. Open the cupboard and tap the coat, scarf and blanket. No price is printed into the artwork. |
| 3, 4 | Keep the original room painted until crossing art, foreground, and actor are ready. The loose paper, jar and kettle travel with the scenery. Check the outward and return pan, feet behind the table, and a deliberately delayed crossing mask. |
| 6 | Book and paper, and shelf and jar have distinct hit areas. Open the actions tray on a 320 px viewport: Show labels is visible without scrolling. Check label collision and the painted object centers. |
| 7, 8 | Play mode names its activity markers. The hunt shows its clue and progress together. Desk study comes first, and the replays are collapsed. The rainy close-up has a visible frame and one return action. |
| 9, 10 | Tie the puzzle close-up to a shelf, place the tea/biscuits interaction at the serving, cue the plane in the world rather than in an unrelated panel, and make the active timed star stand out. |
| 11 | Interpret saved study wall times in the profile zone for the planner and notification scheduler. In the fixture, the NCST block is 16:46–17:16 and overlaps tuition in Karachi, UTC, and Los Angeles browsers. Test midnight and DST cases in core. |
| 12, 13 | Put tasks and the next commitment first; move planning to a separate view and secondary row actions into a menu. The review dialog handles keyboard focus, Escape, Cancel and Save. The offline fixture supports Add/Edit but intentionally resets sample data on reload. |
| 14 | Fail with user-facing sign-in copy when service configuration is absent. Developer details go to development logs only. |

## Still requires a different environment

- Use a dedicated signed-in QA account to create and reschedule tasks, reload and check actual server persistence and isolation. Verify the same study time with browser/device and profile zones set differently.
- On Android and iOS hardware, check cold crossing and reachability of each painted tap target; test scheduled study alarms with the app backgrounded, including across local midnight. Browser fixtures and emulator CI do not prove phone delivery.
- These fixes do not change production data, notification permissions, release channels, or the review report itself.
