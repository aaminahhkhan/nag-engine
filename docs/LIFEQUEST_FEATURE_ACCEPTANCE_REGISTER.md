# LifeQuest complete-scope acceptance register — 22 December 2026

This reconciles the approximately 62-feature commitment into 62 **traceable acceptance groups** from the current repository's foundation, requirements, integration contract, chat requirements, X catalog (including G1–G19 and A–O), and immersive room acceptance/visual blueprint. The historical numbered list was not saved in those documents; this is a reconstructed grouping, not proof of the exact original numbering. No unlisted requirements or later owner corrections are excluded. Expand groups if a source contains additional detail; do not delete them to reach a count.

Status: **I** = implementation located in the app/source, not necessarily final UI/release acceptance; **P** = partial implementation or prototype; **G** = remaining gap or acceptance evidence not located. No group is marked owner-approved or release-complete here. Existing tests and CI runs are evidence for specific behaviors only, not the whole group.

| # | Acceptance group | Source/evidence and status | Required completion check |
|---|---|---|---|
| 1 | Identity and sign-in | App, Supabase auth — I | Fresh email account, sign-in/out, returning user retains state, no accidental logout. |
| 2 | Explicit guest / offline entry | App still requires auth — G | New user can plan offline without an account/model; migration to account is explicit and lossless. |
| 3 | First-run onboarding | OnboardingModal — P | Name, optional title, timezone, prayer/routine, reminders, exam and first-plan review; skip/resume/return. |
| 4 | Settings and quiet hours | ProfileSettingsModal — I | Save errors/retry, profile-zone quiet hours, intensity, off switch and no unrequested alerts. |
| 5 | Account privacy/deletion | Auth/RLS, delete-account function — P | Two isolated users; private proof; deletion includes local/cloud data; no secrets in client. |
| 6 | Canonical state and event queue | useLifeQuestData, events, server ledger — P | Refresh, reconciliation, interrupted write/retry and sign-in restore one state and idempotent event history. |
| 7 | One-off tasks | AddTaskModal, occurrence RPC — I | Create/edit/delete, duration/effort/priority, task title validation and exact state in Home/Agenda. |
| 8 | Routine habits | tasks/occurrences — P | Daily/selected-day recurrence, independent completion and future reminders, edit/delete correct series. |
| 9 | Task time and schedule | taskTiming, timezone migrations — I | Profile day and wall time, DST/invalid date rejection, future records and no stale alarms. |
| 10 | Move and reschedule | TaskMoveForm — I | Review before save; cancel leaves unchanged; repeated one-off move context; fixed/routine protection. |
| 11 | Complete, undo and skipped history | occurrence RPC and core — I | One completion receipt; undo reverses values; missed history remains; no duplicate XP/Coins. |
| 12 | Blue Hour Home | HomeScreen, BlueHourHome — P | Approved wireframe and visible touch targets, correct name/level/trust/list/navigation at phone widths. |
| 13 | Blue Hour Agenda | AgendaScreen, shared buttons — P | Finish visual hierarchy, complete/undo, edit/move/delete, loading/errors, empty day and narrow dock. |
| 14 | Unified timeline | agendaTimeline / AgendaTimeline — P | Tasks, routines, linked study, prayers, deadlines ordered in profile timezone; each action opens real source. |
| 15 | Workload and day planning | FreeTimeCard, lifeDay, AgendaDayPreview — P | Fixed blocks, rest, buffers, unknown lengths, overlaps, review before acceptance, no silent mutations. |
| 16 | Morning/in-day/evening review | DayCheckIn, chat — P | Morning and daily reconciliation, travel/rest change proposal, missed day/catch-up, reflection/history. |
| 17 | Meals and hydration | AddTaskModal templates — P | Optional time windows/rounds, no prescriptive diet, safe edit/skip and no coercive rewards. |
| 18 | Medication and supplement reminders | Whole-life contract — G | User-entered dose/source/schedule; taken/skipped/snoozed/not sure; private reminders and no dose inference. |
| 19 | Sleep, rest and appointments | FreeTimeCard, lifeDay — P | Rest/no-work protected, timed appointments unchanged without approval, optional sleep logs. |
| 20 | Project and goal cards | ProjectCardsScreen — I | Create/edit dates/progress/next step; deadlines and learning goals; no duplicate cards. |
| 21 | Exam/subject/chapter plan | ProjectCardsScreen / workloadCapture — P | Subject/syllabus/difficulty/time and spaced revision, usable offline, date-change validation. |
| 22 | Weekly and long-horizon study | WeeklyStudyPlan, StudyStarterReview — P | Review realistic study blocks over multiple days, no overlap, persistence and check history. |
| 23 | Study catch-up and progress | StudyCatchUpReview, StudySessionForm — I | Delays, missed sessions, completion/undo, explicit schedule changes and linked reminders. |
| 24 | Flashcards/revision/practice | RevisionPractice — P | Saved cards, quizzes and practice history; correct review timing; optional AI explanation only. |
| 25 | Focus timers and study with X | CardFocusTimer, DeskStudy — P | Pause/resume/restart recovery; physical desk scene; exact-once reward receipt where eligible. |
| 26 | Task and study notifications | notifications & studyReminders — P | Permission, quiet hours, time, cancel on edit/complete, restart, background and real Android tray. |
| 27 | Prayer tracking | PrayerStrip, prayer RPC — I | Correct local windows and next prayer lock, valid late marks, undo, user opt-in. |
| 28 | Prayer reminder and X rules | prayerDetector, scheduler — P | Timezone/location, early attempts, unlock/reset, non-duplicate private timely alerts. |
| 29 | Promise creation and validation | PromisesScreen, promiseValidation — I | Human-written text, checkability/weight validation, no prompt manipulation, caps and errors. |
| 30 | Checkable promise outcomes | promise RPCs, promiseDetector — P | Task/time/prayer/streak/proof checks and accurate review; history, expiry and revocation. |
| 31 | Vows and noncheckable promises | vow check-in UI and RPC — I | Private optional reflection, capped gains, no unfair loss, repeat prevention. |
| 32 | Android app-usage promise | Original catalog G4/G5 — G | Explicit per-app opt-in usage access, no broad monitoring, accurate duration/off switch and permission revocation. |
| 33 | XP and levels | server ledger, Home — I | Level distinct from trust and Coins; correct reward/undo and unlocks; tamper/account isolation. |
| 34 | Trust/affinity | trust RPC, TrustMeter — P | Capped gains, tier-sensitive tone, reliable checks, visible drop animation/recovery. |
| 35 | Streak and absence | rules, streak tests — P | Missed days keep earned progression; accurate milestones, sympathetic return, no nag spiral. |
| 36 | X rules and context | rulesEngine, XSessionController — P | Catalog global/situation rules, priority/cooldowns/variety, screen-aware speech and no fabricated context. |
| 37 | X poke/escalation | pokeBurst, room visit/session — I | Every single poke reacts; accurate escalation/ejection; no poke reply after task toggles. |
| 38 | Teasing lock/recovery | cooldown, detectors/RPC — P | Accurate flip-lock in unmarked state, mass-mark, combined ladder, timer and essential tool access as agreed. |
| 39 | Chat rule-based intent | XChatScreen, chatIntent — P | Everyday phrasing, multi-item capture, date clarification, consented reviews, no AI dependency. |
| 40 | Optional local AI | localPlannerAI, Chat — P | Private opt-in no paid key, validate structured intent, current-message-only, no automatic writes; live model tests. |
| 41 | Local editable memory | MemoryScreen, usePlannerMemory — I | Current/expired/disabled notes and recap, no invented facts, delete/export and account isolation. |
| 42 | Cross-device memory sync | memorySyncPolicy, SQL proposal — P | Opt-in note review, account verification, revision conflicts, revocation, erase, expiry and two-device QA. |
| 43 | Evidence and folder pairing | ProjectEvidence, fileEvidence — P | Manual evidence/links, scoped folder choice, filename is a clue only, no automatic completion/upload. |
| 44 | Achievement claims and proof | achievements + RewardsScreen — P | User-defined proof/photo/text private review; accepted cards and authored celebration; not just default milestones. |
| 45 | Daily-open gifts | DailyGift and ledger — P | Physical gift reveal, seven-step ladder, retain day after absence, one daily receipt and no duplicated reward. |
| 46 | Single wallet and shop | RewardsScreen, reward ledger — P | Contextual art and honest ownership, coins only, purchase confirm/cancel, repeated purchase/no charge, server QA. |
| 47 | Progression gates/earned unlocks | roomUnlocks, rewards RPC — P | Level/trust milestones, no lost prior ownership, sensible next unlock and ungated planner. |
| 48 | X name, titles, photos, companions | requirements/catalog M–O, roomPhotos, RoomPhotoAlbum — P | Physical earned photo packet, private two-key unlocks, one-time view receipts and X's playful angry reaction; preserve earned photos on trust drop; interactive name reveal, titles, user character/companions and cross-device photo ownership still open; no bought lines/trust. |
| 49 | Cohesive X room layout | XRoomScene — P | Full-screen room, grounded furniture and consistent seated reference, subtle labels and accessible touch. |
| 50 | Two connected room sides | ConnectedRoomPreview — P | Get up or walk directly; behind furniture, no double X/teleport; access arrow and swipe/reduced motion. |
| 51 | Cupboard wardrobe and outfits | CupboardDoors, roomLiving — P | Physical opening, progression, free starter, earned/purchased outfits try-on/equip across poses. |
| 52 | Living ambience and props | RoomAtmosphereOverlay, useRoomLiving — P | Curtains/light/plant/candle/books/bed/desk react in correct depth, local persistence, no overwatering. |
| 53 | X autonomous idles and reactions | XRoomScene, roomDialogue — P | Correct pose transitions/gaze/reading/sulk, one speech beat at a time, context and no repeat spam. |
| 54 | Mat nap | RoomNapMoment — P | Mat posture scaled to chair, natural stir/sit/stand, approved wake line, let sleep stays in room. |
| 55 | Mic surprise | RoomMicMoment — P | Dance, caught expression, dash and chair-edge hands; rare/one actor and clean return. |
| 56 | Folded note/drawer/letter archive | FoldedRoomNote, RoomDrawerScene, FutureLettersPanel — P | Physical readable envelope, read/return reaction, all notes and future letters survive reload. |
| 57 | Paper-star scenes and jar | RoomStarMoment, paperStarJar — P | Real fold, optional shop, 30-Coin example, exact-one genuine star/no replay reward, shelf persistence. |
| 58 | In-room paper airplane | InRoomPaperAirplane, roomAirplaneFlight — P | Physical aim/flight/real landing, depth, X prepare/react, keyboard/reduced-motion and persistence. |
| 59 | Rock-paper-scissors and puzzle | RoomHandDuel, RoomPuzzleCloseup — P | Real hand reveal and dials/clues/latch, saved score/prize, no ghost actors or interruptions. |
| 60 | Scavenger hunt/hide-and-seek/keepsakes | RoomHunt, RoomHideAndSeek, roomActivityAlbum, RoomShelfKeepsakes — P | Discover physically across sides, durable unique clues; hide-and-seek physically changes X's locations on both sides with one actor and unique inspections; current hosted checks and owner/device visual review still open; all earned physical shelf items inspect/reload. |
| 61 | Rain glass, falling stars, tea/snack visits | RainWindowCanvas, FallingStarsPanel, RoomTea — P | In-world effects, gesture priority, X serves/observes, persisted memories, no detached score screen. |
| 62 | End-to-end quality and release | CI, Android QA, manual test guide — P | Complete full journey with fictional real accounts on web/Android, offline recovery, devices, accessibility, performance, auth/RLS/ledger; inspect screenshots and owner approval. |

## Evidence checkpoints

- PR #21 includes the Agenda timeline and optional local-model adapter. Existing core/notification/type checks succeeded on the first commit's GitHub workflow; browser and Android results must be checked separately.
- Physical shelf changes use the existing saved room activity progress rather than creating a new inventory. The game album and shelf share the same derivation; UI smoke checks empty/earned, 44px targets, all four objects, and persistence.
- Verified `637a190` [web integration run 51014148781](https://github.com/aaminahhkhan/nag-engine/actions/runs/51014148781): 338 core, 8 room, 7 notification and 5 timeline/AI tests passed, both typechecks and web export passed, plus synthetic signed-in and real browser tests, including all four physical shelf viewports and reloads. `a314c5a` [isolated Android run 51012842257](https://github.com/aaminahhkhan/nag-engine/actions/runs/51012842257) passed native Agenda completion/undo, rest, tabs, move, Add task, denied/restored permission, replacement and Android API 36 task/study notifications while asleep. This is emulator evidence, not proof of every Android feature.
- Follow-up persistence change distinguishes missing from unreadable room saves; it must not silently reset existing memories. Adds real game-earned shelf checks, a damaged-save recovery/retry check, and native timeline route checks. Direct decoder assertions and syntax checked locally; hosted CI must independently verify the full follow-up.
- Verified `ad8abf9` [web integration run 51015843199](https://github.com/aaminahhkhan/nag-engine/actions/runs/51015843199): 340 core, 8 room, 7 notification and 5 timeline/AI tests passed, full Chromium suite including earned shelf and preserved damaged bytes. [Android API 36 run 51015843023](https://github.com/aaminahhkhan/nag-engine/actions/runs/51015843023) passed native timeline task/study routes, Agenda completion/undo, rest, tabs, Move/Add and real OS notifications during emulator sleep.
- Hide-and-seek adds six physical furniture hiding places (three per connected side), no consecutive duplicate location, unique inspections, one visible actor and animated return to the appropriate room side. The round is recreational session state (no new wallet, no reward claims); game history persistence if required and real on-device/owner acceptance are not marked complete. Added core and 320/390/430px Chromium tests of both sides and reduced motion at 430px; hosted verification pending. Chair-side checkpoint `b5691d4` already passed both typechecks, core and app regression tests and web export.
- Verified `b5691d4` [full web run 51018475423](https://github.com/aaminahhkhan/nag-engine/actions/runs/51018475423): 343 core + 8 room + 7 notification + 5 timeline/AI tests and the entire Chromium suite passed. Chair-side hide-and-seek passed 320/390/430px with distinct locations, physical search, reveal, duplicate-guess protection and no extra actor. Android run 51018475400 failed before app compilation (Gradle could not resolve Foojay toolchain plugin); subsequent run 51019126414 is separate, no app/Android test result implied. Cupboard-side checkpoint `e852d38` is in CI.
- Added an earned photo collection in the actual drawer, with three original X-art snapshots, local per-account durable earned/viewed IDs, a distinct physical photo packet, and a playful angry reaction with no trust/XP/coin mutation. Chosen provisional gates use the catalog's example levels 5/15/20 and trust tier boundaries 25/50/75; these need owner balancing approval. Locked photos are teased without unveiling art, past earned items remain after a drop, and unreadable stored photos must not be overwritten. Added direct core checks and multi-size Chromium checks of unlocks, views, persisted ownership, account-key isolation and non-overlapping note/photo targets. Production/cloud retention, remaining name/title/companion work and the new hosted test results remain open.
- Browser QA fixtures use synthetic data, not production or personal data. A real Ollama instance, real cross-device storage, physical Android notification receipt, and full owner visual acceptance remain separate gates.
