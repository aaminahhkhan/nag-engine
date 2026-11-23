-- Close-out bug fix & hardening:
-- 1. Revoke direct DELETE on public.tasks from authenticated (hard delete would
--    cascade to completed occurrences, breaking trivial-task accounting and undo).
-- 2. Narrow UPDATE on public.tasks for authenticated to editable columns only
--    (title, important, effort, schedule_time, duration_min, recurrence).
-- 3. Add public.delete_task(p_task_id, p_client_event_id) server function to
--    soft-delete a task, remove its pending occurrences only, keep completed
--    occurrences and ledgers intact, and log one idempotent task_deleted event.

drop policy if exists tasks_delete_own on public.tasks;

revoke delete on public.tasks from public, anon, authenticated;
revoke update on public.tasks from public, anon, authenticated;

grant update (title, important, effort, schedule_time, duration_min, recurrence)
  on public.tasks to authenticated;

create or replace function public.delete_task(
  p_task_id uuid,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_archived_at timestamptz;
  v_deleted_pending integer := 0;
  v_event_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_task_id is null then
    raise exception 'Task id is required' using errcode = '22023';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  update public.tasks as tasks
  set archived_at = coalesce(tasks.archived_at, pg_catalog.clock_timestamp())
  where tasks.id = p_task_id
    and tasks.user_id = v_user_id
  returning tasks.archived_at into v_archived_at;

  if not found then
    raise exception 'Task not found or not owned by caller' using errcode = 'P0002';
  end if;

  delete from public.task_occurrences as occurrences
  where occurrences.task_id = p_task_id
    and occurrences.user_id = v_user_id
    and occurrences.status = 'pending';

  get diagnostics v_deleted_pending = row_count;

  insert into public.events (
    user_id,
    client_event_id,
    type,
    payload,
    screen,
    occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    'task_deleted',
    pg_catalog.jsonb_build_object('task_id', p_task_id),
    'home',
    pg_catalog.clock_timestamp()
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'task_id', p_task_id,
    'archived_at', v_archived_at,
    'pending_occurrences_deleted', v_deleted_pending,
    'logged', v_event_id is not null
  );
end;
$function$;

revoke all on function public.delete_task(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_task(uuid, uuid) to authenticated, service_role;
