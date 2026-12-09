# LifeQuest full-vision integration — implementation contract

Status: implementation branch; **not** a claim of completed features. Source of truth: `docs/LIFEQUEST_CHAT_REQUIREMENTS.md`, `docs/requirements.md`, `docs/foundation-spec.md`, X catalog and line bank. Preserve current data, XP, Coins, trust, purchases, gifts, ownership, art, user sessions and existing features. Never modify PEMS.

## Product promise

LifeQuest is a life planner embodied by X and an earned, illustrated world. Every interaction must have a reason, an observable effect, and a consistent history. Users can use the planner without AI, buying anything, checking in daily, or unlocking cosmetics. No Wishes.

## Scope commitment — complete requested feature set (owner clarification, 2026-12-09)

The owner requires **all features previously discussed (described as approximately 62 features)** in the finished app. **Do not reinterpret "freeze new features" as permission to cut any previously requested feature or ship a reduced MVP as the completed LifeQuest.** A freeze means avoid unrelated additions and focus on implementing, integrating, and testing the agreed requirements.

- The existing product chat requirements, original requirements ledger, full-vision contract, room acceptance documents, and X catalog remain in scope; newer explicit decisions supersede conflicting earlier proposals.
- Implementation may proceed in safe, testable slices, with interim builds clearly labeled unfinished. An early usable version is **not** a substitute for the complete requested product.
- Before declaring completion, reconcile the approximately 62 requested items into a single traceable inventory with an exact counted list and individual evidence: implemented, connected to canonical state, tested in the running app, and Android-verified where applicable. The **exact item count has not yet been independently reconciled**, so never assert that 62/62 are finished based on this note.
- Do not silently mark difficult requests "out of scope," replace them with mock cards, or erase existing work. Call out dependencies and feasibility constraints transparently while retaining the requested outcome.
- Maintain stability, privacy, free core usage, and existing user data and progression while delivering the whole vision. Do not modify other repositories or push to main/release without verified acceptance.

## One connected user journey

1. **First run**: account or explicit local guest choice; X introduction; preferred name and optional form of address; timezone and quiet hours; task/routine/prayer preferences; reminder opt-in; optional goals/exams; first plan preview. Every step is skippable except essential storage/account requirements. No notifications before opt-in. Returning users never re-enter onboarding. Resume partially finished setup without wiping data.
2. **Morning/first visit**: reconcile yesterday without shame; show today from scheduled occurrences, routines, projects/exams and user-chosen priorities; present available time, rest and quiet options; offer a *reviewable* plan. X refers to actual events, not fabricated memory.
3. **During day**: one canonical task state and event history drives Agenda, Home, X chat, notifications, XP, Coins, streak and trust; completing, undoing, moving or deleting an item updates every view and cancels/replaces stale notifications. A task is never marked done from a filename or inferred chat.
4. **Evening/next visit**: review done/skipped/rescheduled items, commitments, optional reflection, and next-day suggestions. Missed days do not reset all earned progression or force shame.
5. **Progression**: server-authoritative XP -> level; reliability -> trust; earned Coins -> one wallet; gifts/achievements -> inventory; unlock registry -> room, cupboard, collections, outfits, character content. Each reward has a durable receipt; retries never double-award. Room ownership, visuals, chat and Home read the same unlock state.
6. **X**: consume current screen, consented memory, recent events, task status, relationship/trust, fatigue and mood. Output a contextual line/action with reason and cooldown; only one dialogue beat sequence at a time. X's room reactions are independent of task checkmarks. User can mute, disable nagging, delete memory and access essential tools during room cooldown.
7. **Optional AI**: explicit consent and transparent provider; constrained tool intents for create/edit/plan; preview before any mutation; deterministic fallback for no network, provider error, no model or zero budget. Never ship secrets in client, auto-upload folders or claim scripted lines are AI.
8. **Phone reliability**: permission and channel status; local notification schedule/cancel/reconcile after changes, app restart and timezone change; respect quiet hours; physical Android verification required before release claim.

## Integration architecture

- **Canonical state**: existing Supabase account-scoped tables and server RPCs remain authoritative for rewards, trust, unlocks and inventory. No second local wallet or trust system. Client state is a read model with pending/offline action queue and explicit conflict resolution.
- **Domain events**: `task.created/updated/completed/undone`, `routine.generated`, `prayer.marked`, `promise.reviewed`, `plan.previewed/accepted/discarded`, `gift.claimed`, `item.purchased/equipped`, `room.entered/interacted`, `x.spoke`. All mutating actions have idempotency keys. Read-only previews do not award XP, Coins, trust or stars.
- **Planner orchestration**: one module converts user intentions to draft operations, checks schedule conflicts/timezone/rest, and commits only approved operations. Reuse existing exam cards and study planner, don't create duplicate systems.
- **Companion orchestration**: one context selector -> safety/privacy filter -> deterministic rule selection -> optional AI wording -> line/action queue -> UI or permitted notifications. Never invent personal history. Screen and quiet-mode aware.
- **Progression orchestration**: declarative milestones in unlock registry, separate cosmetic vs essential; backward-compatible migrations; existing ownership wins over new gates. The second room side and cupboard prototype stay a preview until transitions, unlock checks and inventory are integrated and approved.
- **Privacy**: memory local by default, cross-device opt-in and revocable; per-file/folder scope; no background broad monitoring; proof is a clue, not automatic task completion; delete/export controls.

## Build slices and acceptance tests (ordered)

### S1. Truthful state and navigation
Map every currently visible screen/action to its canonical data source and side effects. Fix disconnected buttons, duplicate state, stale XP/Coins and back/reload behavior. Tests: task complete/undo, gift claim, shop purchase, room equip, reload, sign-out/in with fictional account; all screens agree.

### S2. Real first-run setup
Build resumable onboarding with account, name, timezone, quiet hours, optional prayer/routine setup, notification permission explanation and first task. Tests: fresh account, skip optional steps, abandon/reopen, existing account, declined permission, offline recovery.

### S3. The daily loop
Build morning view, plan proposal/accept/discard, in-day check-in and evening review, using existing tasks, exam cards and study planner. Tests: empty day, packed day, 25 free minutes with rest option, missed day, changing exam deadline, no duplicate reminders, reload.

### S4. X brain and editable memory
Use consented short-/long-term memory and event history, mood/fatigue/trust; rule-driven behavior offline, optional AI only for intent understanding/wording. Tests: no AI key, no fabricated memory, memory revoke/delete, duplicate line prevention, pokes don't fire on task checkmarks, cooldown doesn't block Agenda.

### S5. Earned world
Connect achievements/proof, gift ladder, milestones, shop/inventory, notes/photos/stars, and two-sided room with cupboard and outfits. Keep current approved room art and user-owned items. Tests: level vs trust separation, exact-once reward, no loss of unlocks, walking/chair transition, reduced motion, open cupboard when X walks away.

### S6. Android hardening and release
Real device notifications, Android channels and permissions, safe offline sync, RLS/ledger tests, accessibility, performance, security, account deletion, release identifiers and CI. Do not claim physical notification tests without a device.

## Completion definition

The app is **not complete** until an actual fresh user can set up, plan a day, receive and act on real Android reminders, interact with X, finish/undo tasks, receive durable rewards, return after a missed day, spend Coins, visit the room, and recover all state after app restart and account login. Verify on phone and with isolated synthetic accounts; record test commands and results. Distinguish prototype, integrated, tested and released for every feature.

## Collaboration guardrails

This branch is independent of `review/lifequest-tested` and `main`; do not overwrite Chuchu's ongoing commits. Cherry-pick or merge only after inspecting changes and rerunning tests. Never access production users, deploy public previews, or spend on AI providers without explicit authorization. Keep UI proposals separate until approved.

## Expanded product scope: whole-life orchestration (user direction, 2026-12-09)

The app must manage **the user's whole life**, not only productivity. Supported domains: meals and hydration; user-entered medication and supplements; work/projects; school/university; exam preparation; ongoing learning; sleep/rest; appointments/chores; personal goals; prayer and faith routines; commitments and follow-ups.

### Unified life item model (incremental, backward compatible)
- One common planning interface for a `life_item`: id, owner, domain, title, optional description, source (manual/chat/import), type (one-off/routine/deadline/session/reminder), recurrence, due/start/end, duration, priority, flexibility, completion policy, reminder policy, timezone, privacy level, state and audit events.
- **Do not replace existing tasks, exam cards, prayers or promises with a second conflicting implementation.** Build an adapter/view over existing domain entities first; migrate only after tests demonstrate lossless conversion and account isolation.
- Distinguish *must happen at a fixed time* (prescribed reminder, class, exam, appointment), *time window* (meal), and *flexible* (study, optional learning, chores). Planner never moves a fixed item without explicit confirmation.
- Support quick natural-language capture: “I have an exam next Thursday”, “remind me to eat lunch”, “study chapters 3–5”, “practice Kotlin 20 minutes a day”. Clarify ambiguous dates, timezones and medicine instructions; show structured draft before save.
- A shared calendar/timeline and Today screen surface all domains; filtering does not silo data. Avoid duplicate reminders across source systems.

### Daily planning engine
1. Load all user-authorized commitments and preferences.
2. Reserve fixed appointments, work/class hours, meal and rest windows, and user-configured supplement/medication reminders.
3. Rank deadlines, exam proximity and explicit priorities; break large work/study/learning goals into realistic sessions with buffers.
4. Offer a proposed day with an overload warning, breaks and optional free time; user reviews and accepts changes.
5. React to user-reported delay, early finish, low energy or changed deadline; propose a new plan **without silently modifying anything**.
6. At end of day, reconcile completion and reschedule unfinished flexible items; never mark a meal, supplement or medication as taken based on notification delivery.

### Food, medication and supplement safety
- Food: optional meal windows, user preferences, hydration prompts; no automatic diet prescriptions.
- Medications/supplements: user-entered name, dose, unit, instructions, schedule, start/end date and source; allow “taken”, “skipped”, “snoozed”, “not sure” with timestamp and correction history. Default to **reminder only**, not medical advice or inferred dosing. Avoid suggesting double doses or changing prescribed timing. Surface user-saved instructions; when uncertain, advise checking clinician/pharmacist.
- Sensitive entries are private by default, with explicit consent for memory/AI processing and export/delete controls. Don't include sensitive content in lock-screen text without user opt-in.
- A reminder can be actionable and persistent, but do not infer ingestion from tap or notification disappearance. Provide clear missed-dose guidance to consult saved instructions/clinician, not an invented catch-up dose.

### Learning and exam preparation
- Capture subjects, syllabus, chapters, exam date, difficulty, available time, study method, and confidence; generate reviewable spaced-revision sessions, practice quizzes, catch-up sessions and progress tracking.
- Learning goals support courses, skill trees, lessons, practice, review and milestones. Optional AI can explain/quiz, but core tracking works offline.
- Competing commitments are resolved in one scheduler; exam deadlines take priority based on user preference, not hidden arbitrary penalties.

### Engagement and X behavior
- X refers to specific user-authorized context: “You planned lunch at 1; still need a break?” or “Your exam is in three days; shall we shift practice to tomorrow?” Avoid nagging about health, guilt, or fabricated activity.
- Morning check-in, context-aware in-day prompts, evening review and gentle recovery after absence. Quiet hours, notification categories, intensity, mute and rest mode always respected.
- Rewards recognize completed self-reported actions without turning medicine use, eating, prayer or health adherence into coercive game mechanics. Never pressure unsafe behavior for XP or trust.

### Cross-domain acceptance scenarios
- User sets classes 9–3, work 3–7, an exam in five days, lunch at 1, an optional learning goal and a user-entered supplement reminder: the proposed plan contains no overlaps, respects fixed items and shows a manageable study block.
- User reports they are late leaving class: propose a changed flexible study session; leave fixed and medication items unchanged pending approval.
- User marks a supplement “not sure”: no automatic taken status, no second-dose suggestion; history and reminders remain consistent.
- User misses three days: retain progress and ownership, propose catch-up without overwhelming backlog.
- AI offline/provider unavailable: task capture, calendar, notifications, tracking, X rules and review still function.
