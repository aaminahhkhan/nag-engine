# Focused Home preview and consistent task identities

## Observed in actual signed-in screens

At the exact unchanged predecessor `a2c6d0d5aa3afcacb0fbade29af8cedbd181c100`, signed in to the isolated fictional fixture at 320, 390 and 430 CSS pixels, with normal motion at 320/390 and reduced motion at 430. The fixture contains 113 current-day entries (111 pending, one completed, one skipped), two identically titled open “Spotlight review notes” entries with different effort and duration, a saved upcoming class, and a real test-account player balance. No production account or data.

- Home showed the two duplicate rows as literally identical, despite their different work estimates and despite Agenda's existing stable entry ordinals. A person could not tell which task they were checking. The first priority row also omitted the saved 25-minute estimate.
- The only contextual “See all in Agenda (113)” link was underneath all five preview rows. At 320px the 44px link extended beyond the scrollable Today viewport (y541–585, viewport bottom y568). The persistent Agenda dock was still reachable; the in-card handoff was not fully visible.
- Inspected Agenda at all three widths: distinct original ordinals, separate effort/time, coherent planning summary and real full-list filtering. Avoid rewriting that working screen just to recolor it.

## Change

Keep the existing five-item Home preview, full-day count, priority and protected-time logic, primary dock, player identity, distinct paper/teal/gold/berry semantics and all routes. The actual first task displays the saved valid duration when available. Dense previews separate the highlighted first task from the other entries with a compact neutral “More from today / 5 of 113 entries shown” and an immediately reachable contextual “All 113 in Agenda” link to the existing real Agenda. If no verified priority is offered, the neutral preview handoff comes before the list and does not suggest work. Ordinary small agendas keep their original link instead of introducing unnecessary navigation.

Reuse the existing full-day `agendaTaskDisplayLabels` rather than inventing a second identity scheme: Home's ordinal remains stable even when the other entry is filtered or leaves the preview after completion. Distinguish duplicate entries by actual saved effort and valid estimate or “No estimate”; never fabricate an estimate. Labels are display-only; all original task titles, IDs, mutation/lock policy, planner state, rewards and other data remain untouched. No new storage, model, server operation, permission or reward path. No X Room art or navigation changes.

## Verification

The actual 320/390/430 before/after Home and Agenda screenshots were inspected. On the 320px final Home image, the first task remains visible and highlighted; the contextual link is a fully tappable 44px control above the other four entries rather than behind the companion. Both duplicate labels and their distinct effort/estimate can be seen without guessing. The 390/430 screens preserve the same hierarchy, and a second signed-in owner with a single task has the ordinary preview, no dense control or foreign label.

New credential group 169 is append-only; previous 168 groups remain structurally unchanged. Its true fictional sign-in test compares both labels with actual Agenda rows and captures the canonical occurrence ID, verifies the full 113-item list with initial 40-row rendering, then explicitly checks the 40-minute duplicate on Home. Only the matching ID is written, and the other entry's stable ordinal is unchanged when its neighbor leaves the preview. Cold reload and exact Done filter confirm the chosen ID; ordinary Agenda undo writes only that same ID and restores the original count and both Home labels. No hidden task/reward writes or external requests. Keyboard Enter on 430 opens the same route. All 44px targets and geometry are evaluated, not inferred from styles. A provisional 320 run saw a subpixel (0.72px) dock remount measurement delta; the final new test waits for layout and checks one-pixel geometry tolerance across route remounts, without changing the older within-screen exact dock regression.

Physical/native acceptance checklist: on an isolated installed Android account with six or more Today tasks (two same-name), confirm the highlighted entry, preview count, all-list link, duration/unknown estimate, both labels under font scaling and TalkBack, touch the intended duplicate, confirm exact Agenda Done status, cold restart and undo, then confirm active protected time has no first-work suggestion. Native code export is not installed-device execution. All 62 full release acceptance groups remain open for physical-owner, deployed backend and complete release QA. No main, preview, production, other repository or paid services.

### Final exact evidence (1 January PKT)

The new three-width credential group passed. At 390 an actual owner-authored 11:10–11:40 rest window was saved and the real fixture clock advanced into it: the current teal rest window is displayed, the “First on your list” treatment disappears, and the full-Agenda link stays visible above the neutral preview, including after cold restart. The other owner's single-task screen at 430 remains ordinary. The exact 40-minute duplicate's checked state was visible in the green Agenda Done filter (actual fixture progress and unchanged 125 XP/20 Coins in this focus-policy test state). Native installed testing is still pending.

Adjacent unchanged credential HomeSchedule and NaturalToday (each 320/390/430) passed: reserved study/rest, exact deadline routing, owner/source refusal, dense full 40/80/111 task search, status counts and no automatic writes. Adjacent unchanged synthetic FocusedHome, HomeVisualStates and HomeDelayedNavigation (each 320/390/430) passed: all 12 navigation routes, stable dock/portrait/speech, five previews and completion/undo, nine visual states including protected/locked/unverified, actual touch stability under delayed hydration and exact Daily Gift. Total 18 final width-specific browser journeys (9 genuine fictional credential, 9 synthetic). Three baseline width inspections and the earlier candidate runs are not counted. 1,619 core / 270 files, 49 notifications / 4 files, 168 Python tests, both TypeScript checks, three exports, manifest plan, JS syntax and Git diff PASS.

Exact SHA-256:
- Baseline credential web: `75aba3313d3f4b2c2924b7c51c1d64b6cd0b3b8e68b65a8667cfc50b8026d436`.
- Final credential web: `2c91100edb3cc3bd191ad30b350018145b263d6324d4b2ceabd40a9101b9ef17`.
- Final synthetic web: `5888795242681355b1f7292b36502f7c84d7b40345af06f30644f2e1486d22a6`.
- Final Android Hermes: `8d073c2aac40c0877f70abc8be421d9878d27133c485cbd345c265348d9f20ef`.
- Credential manifest 169: `42de024d0af138ea2c8d1d9d61745ecf8a510c80240a29f1d69783b1b1a9e0d2`.
- Inspected final Home screenshots, 320 `7ee4c18815d2248e204f79ea25ad9dbc29f05efa508bf85f9e8706e2429b52b7`, 390 `28d44120fc70aed024b8c07dca76463a0988756b78ae93c77589b41af880a376`, 430 `7a528d8fb94866da214b0535f31801cd4faa76f94ee847c08fe59f9394eb4889`; protected 390 `913a47078e536728b6d2a4361f43815b88b92341f2396bc00aeb02b1ada4f577`; exact checked 390 `820f569647674c7d11630bdaa01ef88b75d01588b275f167ecd99a6a9b9888b7`. Screens come from the built app, not mockups; reproducible by credential group 169.

