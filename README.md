# Project foundation

## Layout

- `apps/mobile`: Expo application for Android, iOS, and web.
- `packages/core`: framework-independent TypeScript package; rules are out of scope for milestone 1.
- `supabase`: local Supabase configuration and the ordered database migration chain.
- `docs/foundation-spec.md`: foundation requirements.
- `docs/x-catalog.md`: add the catalog here when ready; it is not needed for milestone 1.

## Requirements

- Node.js 22.13 or newer and npm.
- Docker Desktop installed and running for local Supabase.
- Supabase CLI 2.114.0 or a compatible newer release.

## Setup

From the repository root:

```powershell
npm install
supabase start
Copy-Item apps/mobile/.env.example apps/mobile/.env.local
```

Set the local Supabase URL and publishable/anon key in `apps/mobile/.env.local`, then start the app:

```powershell
npm run start --workspace mobile
```

Build and install a development client before the first native launch; Expo Go is not used. The web target runs with `npm run web --workspace mobile`.

Run the database migration and database tests after starting Supabase:

```powershell
supabase db reset
supabase test db
```

## Hosted dev database tests

The hosted development project `calmbezfeoijulrrrfdt` has pgTAP installed in the `extensions` schema and grants schema usage to the Supabase CLI test role `cli_login_postgres`. The hosted pgTAP runner also requires Docker Desktop to be running because it launches `pg_prove` in a container.

One-time setup for this development project only:

```sql
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to cli_login_postgres;
```

Never apply this test-role grant or the hosted test setup to production.

## Migration chain

Migrations are stored only in `supabase/migrations/` and use Supabase's 14-digit timestamp ordering. Milestone 1 starts with `20261119000000_foundation_m1.sql`; future migrations append a strictly later timestamp without renumbering existing files. The RLS test is in `supabase/tests/rls_isolation.test.sql`.

## Milestone 2

- [x] Implement server-side account deletion for the delete-my-data path (`supabase/functions/delete-account`). Note: `delete-account` uses `Access-Control-Allow-Origin: *` for development; production deployments must restrict allowed origins.
- [ ] Keep the occurrence-action idempotency table as a temporary dedupe cache; Milestone 3 connects `client_event_id` to `events`, and `occurrence_action_results` is retained for M2 regression compatibility.

## Known gaps (deferred)

- Users can change their own timezone in `profiles`.
- Task `effort` is self-declared and instant create-and-complete is currently unrestricted.
- `ensure_occurrences` accepts far-future dates (future-dated completions are blocked by the M2 hardening trigger, but occurrence rows can still be pre-created).
- Task titles have no length limit.
- In Milestone 5, `rule_history`, cooldowns, daily caps, and the teasing-fatigue tier live in memory and reset on reload; they get persisted (`nag_log`) in Milestone 8.
- The 2-minute 6-flip task lock in Milestone 5 is client-side only and is replaced by the server-enforced cooldown in Milestone 8.

## Dev-only config & functions (remove before production launch)

- `public.config` key `dev_tools_enabled` (set to `false` or remove before production launch).
- `public.config` key `dev_prayer_offset_minutes` (default `0`; reset to `0` or remove before production launch).
- Server RPCs gated by `dev_tools_enabled` (drop before production launch):
  - `public.dev_set_trust(integer)`
  - `public.dev_seed_history(integer, numeric)`
  - `public.dev_clear_history()`
  - `public.dev_seed_tease_days(integer)`
  - `public.dev_clear_tease_days()`
  - `public.dev_unlock_prayers(date)`
  - `public._assert_dev_tools_enabled()`
- Client route `#/dev` (`apps/mobile/src/components/DeveloperHome.tsx`): remove or gate behind `__DEV__` before Play Store release.

## Version baseline

Verified against the npm registry and Expo SDK 58 documentation on 2026-11-19: Expo 58.0.26, React Native 0.88.1, React 19.3.0, Supabase JS 2.119.1, and Vitest 5.1.1.