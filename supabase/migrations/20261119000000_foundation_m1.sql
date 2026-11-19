create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  gender text not null default 'unset' check (gender in ('male', 'female', 'unset')),
  timezone text not null default 'UTC',
  prayer_location jsonb,
  onboarded_at timestamptz,
  intensity smallint not null default 2 check (intensity between 1 and 3),
  quiet_hours_start time,
  quiet_hours_end time,
  nags_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('routine', 'one_off')),
  important boolean not null default false,
  schedule_time time,
  duration_min integer check (duration_min is null or duration_min > 0),
  recurrence jsonb,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.task_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  occurrence_date date not null,
  scheduled_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  completed_at timestamptz,
  xp_awarded integer not null default 0,
  coins_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique (task_id, occurrence_date),
  constraint task_occurrences_task_owner_fkey
    foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_event_id uuid not null,
  type text not null check (type in (
    'app_opened', 'app_closed', 'screen_viewed', 'x_poked', 'task_created',
    'task_edited', 'task_deleted', 'task_completed', 'task_uncompleted',
    'task_rescheduled', 'prayer_marked', 'prayer_unmarked', 'promise_created',
    'promise_deleted', 'achievement_claimed', 'nag_shown', 'nag_dismissed'
  )),
  payload jsonb not null default '{}'::jsonb,
  screen text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, client_event_id)
);

create table public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp_total integer not null default 0,
  level integer not null default 1,
  coins integer not null default 0,
  trust smallint not null default 20 check (trust between 0 and 100),
  streak_current integer not null default 0,
  streak_best integer not null default 0,
  last_active_date date,
  mood text,
  cooldown_until timestamptz,
  shutdowns_today integer not null default 0,
  flags jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null,
  ref_type text,
  ref_id uuid,
  created_at timestamptz not null default now()
);

create table public.coin_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null,
  ref_type text,
  ref_id uuid,
  created_at timestamptz not null default now()
);

create table public.trust_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null,
  ref_type text,
  ref_id uuid,
  created_at timestamptz not null default now()
);

create table public.config (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now()
);

create table public.unlock_registry (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('feature', 'content', 'x_behavior', 'character', 'cosmetic')),
  name text not null,
  requires jsonb not null default '{}'::jsonb,
  reward jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (kind, name)
);

create table public.user_unlocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  unlock_id uuid not null references public.unlock_registry (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, unlock_id)
);

create index events_user_type_occurred_at_idx
  on public.events (user_id, type, occurred_at);

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_occurrences enable row level security;
alter table public.events enable row level security;
alter table public.user_state enable row level security;
alter table public.xp_ledger enable row level security;
alter table public.coin_ledger enable row level security;
alter table public.trust_ledger enable row level security;
alter table public.config enable row level security;
alter table public.unlock_registry enable row level security;
alter table public.user_unlocks enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (auth.uid() = user_id);
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (auth.uid() = user_id);
create policy profiles_update_own on public.profiles
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy profiles_delete_own on public.profiles
  for delete to authenticated using (auth.uid() = user_id);

create policy tasks_select_own on public.tasks
  for select to authenticated using (auth.uid() = user_id);
create policy tasks_insert_own on public.tasks
  for insert to authenticated with check (auth.uid() = user_id);
create policy tasks_update_own on public.tasks
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy tasks_delete_own on public.tasks
  for delete to authenticated using (auth.uid() = user_id);

create policy task_occurrences_select_own on public.task_occurrences
  for select to authenticated using (auth.uid() = user_id);
create policy task_occurrences_insert_pending_own on public.task_occurrences
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and completed_at is null
    and xp_awarded = 0
    and coins_awarded = 0
  );

create policy events_select_own on public.events
  for select to authenticated using (auth.uid() = user_id);
create policy events_insert_own on public.events
  for insert to authenticated with check (auth.uid() = user_id);

create policy user_state_select_own on public.user_state
  for select to authenticated using (auth.uid() = user_id);
create policy xp_ledger_select_own on public.xp_ledger
  for select to authenticated using (auth.uid() = user_id);
create policy coin_ledger_select_own on public.coin_ledger
  for select to authenticated using (auth.uid() = user_id);
create policy trust_ledger_select_own on public.trust_ledger
  for select to authenticated using (auth.uid() = user_id);

create policy config_select_authenticated on public.config
  for select to authenticated using (true);
create policy unlock_registry_select_authenticated on public.unlock_registry
  for select to authenticated using (true);
create policy user_unlocks_select_own on public.user_unlocks
  for select to authenticated using (auth.uid() = user_id);

revoke all on table
  public.profiles,
  public.tasks,
  public.task_occurrences,
  public.events,
  public.user_state,
  public.xp_ledger,
  public.coin_ledger,
  public.trust_ledger,
  public.config,
  public.unlock_registry,
  public.user_unlocks
from public, anon, authenticated;

grant select, insert, update, delete on public.profiles, public.tasks to authenticated;
grant select on public.task_occurrences to authenticated;
grant insert (user_id, task_id, occurrence_date, scheduled_at)
  on public.task_occurrences to authenticated;
grant select on public.events to authenticated;
grant insert (user_id, client_event_id, type, payload, screen, occurred_at)
  on public.events to authenticated;
grant select on public.user_state, public.xp_ledger, public.coin_ledger, public.trust_ledger to authenticated;
grant select on public.config, public.unlock_registry, public.user_unlocks to authenticated;

grant all privileges on table
  public.profiles,
  public.tasks,
  public.task_occurrences,
  public.events,
  public.user_state,
  public.xp_ledger,
  public.coin_ledger,
  public.trust_ledger,
  public.config,
  public.unlock_registry,
  public.user_unlocks
to service_role;