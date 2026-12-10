"""Exercise real concurrent task and wallet transactions on a disposable PostgreSQL database."""
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import psycopg

MIGRATIONS = Path(__file__).resolve().parents[2] / "migrations"
DSN = os.environ["REWARD_TEST_DSN"]
USER = uuid4()
OTHER = uuid4()
TASK = uuid4()
OCCURRENCE = uuid4()
RETRY = uuid4()


def install_fixture(db):
    assert db.info.dbname == "reward_test", "An empty reward_test database is required"
    assert db.execute("select to_regclass('public.user_state')").fetchone()[0] is None
    db.execute("""
        create role anon;
        create role authenticated;
        create role service_role;
        create schema auth;
        create function auth.uid() returns uuid language sql stable as
          $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
        create function public._now() returns timestamptz language sql stable as
          $$ select now() $$;
        create table profiles (user_id uuid primary key, timezone text);
        create table user_state (user_id uuid primary key, cooldown_until timestamptz,
                                 xp_total integer, coins integer, level integer);
        create table tasks (id uuid primary key, user_id uuid, effort smallint, important boolean);
        create table task_occurrences (id uuid primary key, task_id uuid, user_id uuid,
            occurrence_date date, status text, completed_at timestamptz,
            xp_awarded integer, coins_awarded integer);
        create table task_locks (user_id uuid, task_id uuid, locked_until timestamptz);
        create table config (key text primary key, value jsonb);
        create table xp_ledger (user_id uuid, delta integer, reason text, ref_type text, ref_id uuid);
        create table coin_ledger (like xp_ledger);
        create table occurrence_action_results (
            user_id uuid, client_event_id uuid, action text, occurrence_id uuid, result jsonb,
            primary key (user_id, client_event_id));
        create table events (user_id uuid, client_event_id uuid, type text, payload jsonb,
                             screen text, occurred_at timestamptz);
        insert into config values ('edit_window_days','7'), ('xp_per_effort','10'),
          ('important_multiplier','1.5'), ('coins_divisor','5'),
          ('trivial_full_xp_per_day','3'), ('level_xp_base','50');
    """)
    # Use the deployed RPC definitions directly so the test runs their real ledger logic.
    source = (MIGRATIONS / "20261129000000_dev_clock_t1.sql").read_text(encoding="utf-8")
    for name in ("complete_occurrence", "uncomplete_occurrence"):
        definition = re.search(
            rf"create or replace function public\.{name}\(.*?\$function\$;",
            source, flags=re.DOTALL,
        )
        assert definition, name
        db.execute(definition.group())
        db.execute(f"grant execute on function public.{name}(uuid, uuid) to authenticated")
    db.execute((MIGRATIONS / "20261210000000_serialize_reward_ledger_writes.sql").read_text())
    db.execute("insert into profiles values (%s,'UTC'),(%s,'UTC')", (USER, OTHER))
    db.execute("insert into user_state values (%s,null,45,9,1),(%s,null,0,0,1)", (USER, OTHER))
    db.execute("insert into xp_ledger values (%s,45,'fixture',null,null)", (USER,))
    db.execute("insert into coin_ledger values (%s,9,'fixture',null,null)", (USER,))
    db.execute("insert into tasks values (%s,%s,2,false)", (TASK, USER))
    db.execute("""
        insert into task_occurrences
        values (%s,%s,%s,(now() at time zone 'UTC')::date,'pending',null,0,0)
    """, (OCCURRENCE, TASK, USER))


def mutate_task(client, action, request_id):
    with client.transaction():
        client.execute("set local role authenticated")
        client.execute("select set_config('test.uid',%s,true)", (str(USER),))
        return client.execute(
            f"select public.{action}(%s,%s)", (OCCURRENCE, request_id)
        ).fetchone()[0]


def update_wallet(wallet, amount):
    # Mirror the lock/update/ledger order used by the gift and Shop RPC.
    wallet.execute("select user_id from user_state where user_id=%s for update", (USER,))
    wallet.execute("update user_state set coins=coins+%s where user_id=%s", (amount, USER))
    wallet.execute("insert into coin_ledger values (%s,%s,'wallet',null,null)", (USER, amount))


def race(control, wallet, client, *, action, request_id, amount):
    with ThreadPoolExecutor(max_workers=1) as executor:
        try:
            update_wallet(wallet, amount)
            task = executor.submit(mutate_task, client, action, request_id)
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline:
                blockers = control.execute(
                    "select pg_blocking_pids(%s)", (client.info.backend_pid,)
                ).fetchone()[0]
                if wallet.info.backend_pid in blockers:
                    break
                assert not task.done(), "Task transaction did not wait for the wallet"
                time.sleep(0.025)
            else:
                raise AssertionError("Task transaction never reached the pending wallet write")
            wallet.commit()
            return task.result(timeout=10)
        finally:
            wallet.rollback()


def assert_balance(db, expected):
    actual = db.execute("""
        select xp_total, coins, level,
          (select sum(delta) from xp_ledger where user_id=%s),
          (select sum(delta) from coin_ledger where user_id=%s)
        from user_state where user_id=%s
    """, (USER, USER, USER)).fetchone()
    assert actual == (*expected, *expected[:2]), actual
    other = db.execute("select xp_total,coins,level from user_state where user_id=%s", (OTHER,)).fetchone()
    assert other == (0, 0, 1), other


with (
    psycopg.connect(DSN, autocommit=True) as control,
    psycopg.connect(DSN) as wallet,
    psycopg.connect(DSN) as client,
):
    install_fixture(control)

    result = race(control, wallet, client, action="complete_occurrence", request_id=RETRY, amount=10)
    assert (result["xp_total"], result["coins"], result["level"]) == (65, 23, 2), result
    assert_balance(control, (65, 23, 2))
    assert mutate_task(client, "complete_occurrence", RETRY) == result
    assert_balance(control, (65, 23, 2))

    undo = race(control, wallet, client, action="uncomplete_occurrence", request_id=uuid4(), amount=-7)
    assert (undo["xp_total"], undo["coins"], undo["level"]) == (45, 12, 1), undo
    assert_balance(control, (45, 12, 1))
    assert control.execute("select count(*) from events").fetchone()[0] == 2

print("PASS: concurrent gift and completion, purchase and undo, replay, ledger totals, level, and account isolation")
