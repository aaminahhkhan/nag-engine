# LifeQuest foundation spec

For the build bot · Draft Nov 19, 2026 · based on the audit of the old app and the X Situation Catalog

## 1. What this covers

This spec covers the foundation only: project setup, auth, database, event log, server-side rules for XP, Coins and trust, and the rules-engine skeleton. It does not cover animation, the shop screens, promise checking, Android native features, or companion characters. Those plug into this foundation later (section 11).

## 2. Stack

- **App:** Expo (React Native) with TypeScript, one codebase for Android and web. Use development builds, not Expo Go, because native Android modules come later. Check current Expo and library versions before pinning them.
- **Backend:** Supabase (Postgres, Auth, Storage, Edge Functions).
- **Core package:** a pure TypeScript package (`/packages/core`) holding the rules engine, detectors, and XP, Coin and trust formulas. No React, no network, and no clock calls inside it (time is passed in), so it runs in the app and in tests.
- **Repo layout:** `/apps/mobile` (Expo app, also builds for web), `/packages/core`, `/supabase` (one ordered migration chain, edge functions, seed data), `/docs`.
- **AI:** not required anywhere in the foundation. If AI is added later it goes through an edge function, and no key ever ships in the app.

## 3. Non-negotiable rules

1. **Server authority.** The client never writes XP, Coins, trust, level, streaks, or cooldowns. It sends events and actions, and server functions decide.
2. **Every user action is an event**, logged once, with an id the client generates so retries never duplicate.
3. **Behavior lives in data.** Rules, line pools, thresholds, and unlocks are rows or JSON, not if/else in code.
4. **Works offline and without AI.** Rules and lines ship in the app bundle and sync from the server.
5. **Ownership is enforced in the database.** Every table has `user_id` and row-level security. Related rows are tied together with composite foreign keys that include `user_id`, so one user can never reference another user’s rows.
6. **Ledgers for value.** XP, Coins, and trust are append-only ledger rows, and the totals are derived from them.
7. **One migration chain**, numbered with no gaps, and the README matches it.

## 4. Schema (v1)

Conventions: uuid ids, `user_id uuid not null` on every table, `created_at timestamptz default now()`, RLS on, and policies of the form `auth.uid() = user_id`. Tables marked (read-only) can be read by the client but written only by server functions.

**Shared reference tables (exception).** `config`, `unlock_registry`, `rules`, `line_pools`, `lines`, `shop_items`, and `prayer_times_cache` hold app-wide data, so they have **no** `user_id`. Signed-in clients can read them (select only) and never write them; only migrations and the service role change them. This overrides “every table has `user_id`” in sections 3 and 4. Everything else is a per-user table, and `user_unlocks` stays per-user.

- **profiles:** user\_id (pk), display\_name, gender (male, female, unset), timezone (IANA), prayer\_location (lat, lng, method), onboarded\_at, intensity (1 to 3), quiet\_hours (start, end), nags\_enabled.
- **tasks:** id, user\_id, title, kind (routine or one\_off), important, schedule\_time (nullable), duration\_min (nullable), recurrence (jsonb, days of the week for routines), archived\_at. Unique (id, user\_id).
- **task\_occurrences:** id, user\_id, task\_id, occurrence\_date (date in the user’s timezone), scheduled\_at, status (pending, done, skipped), completed\_at, xp\_awarded, coins\_awarded. **Unique (task\_id, occurrence\_date)**, and a foreign key (task\_id, user\_id) to tasks (id, user\_id). Routines get one row per day, created on first open or by a daily job. One-offs get one row.
- **prayer\_occurrences:** id, user\_id, prayer, occurrence\_date, window\_start, window\_end, status, marked\_at. Unique (user\_id, prayer, occurrence\_date). Prayer times are cached per day and location in `prayer_times_cache`.
- **events (append-only):** id, user\_id, client\_event\_id (unique per user), type, payload jsonb, screen, occurred\_at (client time), received\_at (server time). Index on (user\_id, type, occurred\_at).
- **user\_state (read-only):** user\_id (pk), xp\_total, level, coins, trust, streak\_current, streak\_best, last\_active\_date, mood, cooldown\_until, shutdowns\_today, flags jsonb.
- **xp\_ledger, coin\_ledger, trust\_ledger (read-only, append-only):** id, user\_id, delta, reason, ref\_type, ref\_id, created\_at. The totals in user\_state change in the same transaction as each ledger insert.
- **promises:** id, user\_id, text, check\_type (task\_linked, time\_based, prayer\_linked, streak, proof, app\_usage, vow), params jsonb, weight (set by the server), status (active, kept, broken, ended), starts\_at, ends\_at. **promise\_results:** id, user\_id, promise\_id, date, result.
- **achievements:** id, user\_id, title, note, proof\_path, status (pending, accepted, questioned).
- **rules:** id, enabled, family, detector, conditions jsonb, screens jsonb (where it may speak), min and max trust tier, min and max level, cooldown\_s, daily\_cap, priority, speaker, pool\_id, delivery (bubble, notification, both), beats jsonb (delays between messages).
- **line\_pools and lines:** pool\_id, text, tags. Lines are loaded from JSON in the bundle and synced from the server.
- **nag\_log:** id, user\_id, rule\_id, line\_id, delivered\_via, shown\_at, dismissed\_at.
- **unlock\_registry:** id, kind (feature, content, x\_behavior, character, cosmetic), name, requires jsonb (for example level 10 and trust 50), reward jsonb. **user\_unlocks:** user\_id, unlock\_id, unlocked\_at. New level and trust unlocks are added later as rows here, with no schema change.
- **shop\_items, inventory, purchases, daily\_gift\_state:** defined now, built later.
- **config:** key, value jsonb. Holds every threshold from the Starting values table in the catalog doc.

## 5. Server functions (the only way state changes)

Each is a Postgres function or edge function, runs in one transaction, is idempotent on `client_event_id`, and checks that `auth.uid()` owns every row it touches.

- **complete\_occurrence(occurrence\_id, client\_event\_id):** marks the occurrence done, computes XP and Coins from the formulas in config (with diminishing returns for repeated trivial tasks), writes ledger rows, updates user\_state, level, and streak, and returns the new state. Refuses if already done.
- **uncomplete\_occurrence(...):** reverses with negative ledger rows. This fixes the old app, where undo left XP behind.
- **mark\_prayer and unmark\_prayer:** check the prayer window on the server.
- **log\_event(...):** inserts into events and dedupes on client\_event\_id.
- **adjust\_trust(...):** server-only, called by promise checks and rules. Applies the daily gain cap, the ceiling (25 + 3 × level, max 100), and the loss amounts from config.
- **claim\_daily\_gift and purchase\_item:** built later.

The client has no write access to user\_state, the ledgers, or user\_unlocks.

## 6. Event log v1

Types: app\_opened, app\_closed, screen\_viewed, x\_poked, task\_created, task\_edited, task\_deleted, task\_completed, task\_uncompleted, task\_rescheduled (from, to), prayer\_marked (prayer, within\_window), prayer\_unmarked, promise\_created, promise\_deleted, achievement\_claimed, nag\_shown (rule\_id), nag\_dismissed. Every event carries `screen` and `occurred_at`. The client queues events offline and sends them in order.

## 7. Rules engine (packages/core)

Pipeline: recent events plus user\_state plus the current screen plus local time go into the detectors, which produce signals. Candidate rules are matched, filtered, one is picked, and the engine returns a nag.

- **Detector:** a pure function (events, state, now, config) that returns signals. Version 1 detectors: poke\_count, toggle\_loop, bulk\_mark, task\_due, task\_overdue, idle\_in\_app.
- **Rule match:** a rule fires when its detector signal is present, its conditions hold, the current screen allows it, trust tier and level are in range, and its cooldown and daily cap allow it.
- **Global constraints from the catalog, enforced by the engine:** one nag at a time with the priority order (G1, G3); every nag names its cause (G2); accuse only above the detector’s confidence threshold (G4); intensity, quiet hours, and the off switch (G8); screen awareness (G10, G19); no repeating the same line within N days (G7); every poke gets a reaction (G18).
- **Output:** `{ speaker, beats: [{ text, delay_ms }], delivery }`, with `{task}` filled from the user’s own wording (G13).
- The engine only decides. Showing a bubble, scheduling a notification, or applying a shutdown lock is the app’s job.
- **Tests:** feed recorded event streams and assert the exact nag, or no nag.

## 8. Delivery

- **App open:** a message bubble beside X’s icon, and no notification (G11).
- **App closed:** local scheduled notifications for task times (“have you done {task} now?”) followed by the next beats. Cancel and reschedule whenever tasks change. Verify Android notification and background limits during the build.
- **Beats** arrive as separate messages with short delays (G12).

## 9. Auth, privacy, safety

- Supabase email auth. RLS on every table, with a test proving user A cannot read or write user B’s rows through any table or function.
- Profile data, promises, and achievement photos stay private. Proof photos go in a private storage bucket with per-user paths.
- No keys in the app. A delete-my-data path exists from day one, since the Play Store needs it.

## 10. Build order and acceptance checks

1. **Project, auth, schema, RLS.** Check: the isolation test passes and migrations apply from an empty database.
2. **Tasks and occurrences with complete and uncomplete.** Check: a double complete is refused, and undo reverses XP and Coins exactly.
3. **Event log and offline queue.** Check: a retry doesn’t duplicate events.
4. **Rules engine with three rules:** poke reaction, toggle loop, and task due. Check: fixture tests pass.
5. **Bare home screen:** task list, X icon, bubble, link to Agenda. Check: pokes produce reactions on a real device and on web.
6. **Local notifications for task times.** Check: a scheduled task fires one nag delivered in beats.

## 11. Plugs in later (out of scope now)

Promises and their check types, trust unlock effects, achievements with proof, the daily gift, the shop, X’s room, the content of the level and trust unlock registry, X’s moods and animation (Rive or Lottie), the shutdown and cooldown screen, Android usage-access promise checks, companion characters, and AI for borderline classification. Each of these adds rows, detectors, or screens and must not need a schema redesign.

## 12. Source documents

The X Situation Catalog (situations, global rules G1 to G19, starting values) and the requirements ledger define behavior. This spec defines structure.
