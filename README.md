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

- [ ] Implement server-side account deletion for the delete-my-data path.
- [ ] Keep the occurrence-action idempotency table as a temporary dedupe cache; Milestone 3 should connect `client_event_id` to `events` and may fold this table into the event log.

## Version baseline

Verified against the npm registry and Expo SDK 58 documentation on 2026-11-19: Expo 58.0.26, React Native 0.88.1, React 19.3.0, Supabase JS 2.119.1, and Vitest 5.1.1.