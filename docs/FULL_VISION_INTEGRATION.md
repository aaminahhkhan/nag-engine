# LifeQuest full-vision integration — implementation contract

Status: implementation branch; **not** a claim of completed features. Source of truth: `docs/LIFEQUEST_CHAT_REQUIREMENTS.md`, `docs/requirements.md`, `docs/foundation-spec.md`, X catalog and line bank. Preserve current data, XP, Coins, trust, purchases, gifts, ownership, art, user sessions and existing features. Never modify PEMS.

## Product promise

LifeQuest is a life planner embodied by X and an earned, illustrated world. Every interaction must have a reason, an observable effect, and a consistent history. Users can use the planner without AI, buying anything, checking in daily, or unlocking cosmetics. No Wishes.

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
