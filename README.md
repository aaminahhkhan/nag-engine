# LifeQuest (placeholder name)

## Layout

- `apps/mobile`: Expo application (React Native + TypeScript) for Android, iOS, and web.
- `packages/core`: framework-independent TypeScript package holding the rules engine, detectors, promise validation, prayer schedule helpers, and XP/Coin/trust helpers.
- `supabase`: Supabase configuration, Edge Functions (`delete-account`, `prayer-times`), the single ordered SQL migration chain in `supabase/migrations/`, and pgTAP database tests in `supabase/tests/`.
- `docs/foundation-spec.md`: structural foundation spec.
- `docs/x-catalog.md`: X situation catalog (behavior, global rules G1–G19, starting values).
- `docs/x-line-bank.md`: X's line bank (sus tier + teasing fatigue tiers).

## Requirements

- Node.js 22.13 or newer and npm.
- Docker Desktop installed and running (required by `supabase test db --linked --yes` to run `pg_prove` in a container, and for local Supabase if used).
- Supabase CLI 2.114.0 or a compatible newer release.

## Setup

From the repository root:

```powershell
npm install
Copy-Item apps/mobile/.env.example apps/mobile/.env.local
```

Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `apps/mobile/.env.local` (leave `EXPO_PUBLIC_DEV_TOOLS=false` unless testing dev tools). Start the app:

```powershell
npm run start --workspace mobile
```

Build and install a development client before the first native launch; Expo Go is not used. The web target runs with `npm run web --workspace mobile`.

## Verified test & check commands

Core unit tests and TypeScript checks (both workspaces):

```powershell
npm run test:core
npm run typecheck:core
npm run typecheck --workspace mobile
```

Review-branch browser and Android release QA uses fictional loopback accounts, not the hosted database. See [credential QA groups and exact-build receipts](docs/lifequest-credential-browser-shards.md), [synthetic browser integration](docs/lifequest-integration-browser-shards.md) and the [complete-scope acceptance register](docs/LIFEQUEST_FEATURE_ACCEPTANCE_REGISTER.md) with its [latest evidence continuation](docs/LIFEQUEST_ACCEPTANCE_EVIDENCE_CONTINUATION.md). New real-credential browser journeys belong in `apps/mobile/tests/credentialBrowserManifest.json`; the required `web` gate verifies every group receipt.

Hosted dev database (`calmbezfeoijulrrrfdt`) migration check, push, and pgTAP suite (only with explicit authorization for the named development project):

```powershell
supabase migration list --project-ref calmbezfeoijulrrrfdt
supabase db push --dry-run
supabase db push
supabase test db --linked --yes
```

## Hosted dev database tests

The hosted development project `calmbezfeoijulrrrfdt` has pgTAP installed in the `extensions` schema and grants schema usage to the Supabase CLI test role `cli_login_postgres`. The hosted pgTAP runner requires Docker Desktop to be running because it launches `pg_prove` in a container.

One-time setup for this development project only:

```sql
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to cli_login_postgres;
```

Never apply this test-role grant or the hosted test setup to production.

## Migration chain

All SQL schema changes and Postgres RPC functions live exclusively in the single ordered chain under `supabase/migrations/`, using Supabase's 14-digit timestamp ordering from `20261119000000_foundation_m1.sql` through `20261128000200_vow_checkin_and_prayer_xp_fix.sql`. Future migrations append a strictly later timestamp without renumbering existing files.

Postgres SQL functions are applied via `supabase db push` as part of `supabase/migrations/`. `supabase functions deploy` applies only to Deno Edge Functions under `supabase/functions/` (`delete-account`, `prayer-times`).

## Known gaps (deferred)

- Users can change their own timezone in `profiles`.
- Task `effort` is self-declared and instant create-and-complete is currently unrestricted.
- `ensure_occurrences` accepts far-future dates (future-dated completions are blocked by the M2 hardening trigger, but occurrence rows can still be pre-created).
- Task titles have no length limit.
- `delete-account` Edge Function uses `Access-Control-Allow-Origin: *` for development; production deployments must restrict allowed origins.

## Dev-only config & functions (remove before production launch)

- `public.config` key `dev_tools_enabled` (set to `false` or remove before production launch).
- `public.config` key `dev_clock_offset_minutes` (default `0`; ignored by `public._now()` unless `dev_tools_enabled` is `true`).
- `public.config` key `dev_prayer_offset_minutes` (default `0`; reset to `0` or remove before production launch).
- Server RPCs gated by `public._assert_dev_tools_enabled()` (verified dynamically against `pg_proc` in `supabase/tests/dev_guard_t2.test.sql` so every `public.dev_%` function refuses with SQLSTATE `55000` unless `dev_tools_enabled` is `true`; drop before production launch):
  - `public.dev_set_clock(integer)`
  - `public.dev_seed_tasks(integer, smallint, boolean, text, time, date)`
  - `public.dev_create_occurrence(uuid, date)`
  - `public.dev_mark_all_done(date)`
  - `public.dev_set_xp(integer)`
  - `public.dev_adjust_coins(integer)`
  - `public.dev_seed_trivial_completions(integer, date)`
  - `public.dev_set_trust(integer)`
  - `public.dev_seed_history(integer, numeric)`
  - `public.dev_clear_history()`
  - `public.dev_seed_tease_days(integer)`
  - `public.dev_clear_tease_days()`
  - `public.dev_set_tease_tier(text)`
  - `public.dev_set_shutdowns_today(integer)`
  - `public.dev_clear_cooldown()`
  - `public.dev_set_cooldown_until(integer)`
  - `public.dev_unlock_prayers(date)`
  - `public.dev_clear_prayer_locks()`
  - `public.dev_clear_today_prayers(date)`
  - `public.dev_set_prayer_location_preset(text)`
  - `public.dev_reset_vow_checkin(uuid, date)`
  - `public.dev_reset_my_test_data()`
  - `public._assert_dev_tools_enabled()`
- Client Home screen `Dev` button is shown only when `EXPO_PUBLIC_DEV_TOOLS=true`. Inside `DeveloperHome.tsx` (`#/dev`), destructive actions (`Reset My Test Data` requiring typing `RESET`, `Reset Everything` with confirmation, and `Delete Account` requiring typing `DELETE`) live exclusively in the Danger Zone.
- Manual test guide: `docs/manual-test-guide.md` (paired with the **Scenarios** tab in `DeveloperHome.tsx`).

## Version baseline

Verified against `package.json` workspaces: Expo `~58.0.26`, React Native `0.88.1`, React `19.3.0`, Supabase JS `^2.119.1`, TypeScript `6.0.3`, and Vitest `5.1.1`.
