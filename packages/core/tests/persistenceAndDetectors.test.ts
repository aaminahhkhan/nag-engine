import { describe, expect, it } from 'vitest';
import { RulesEngine, XSessionController } from '../src';

describe('M8 Persistence Hydration, Auto-Unlock & Remaining v1 Detectors', () => {
  it('hydrates task_locks from server, stays locked after simulated reload, and auto-unlocks after timer', () => {
    const t0 = new Date('2026-11-23T12:00:00Z');
    const lockedUntil = new Date('2026-11-23T12:02:00Z'); // 2 min lock

    // Simulate a fresh page reload -> brand new controller hydrated from server
    const reloaded = new XSessionController({ randomFn: () => 0 });
    reloaded.hydrateFromServer({
      now: t0,
      taskLocks: [{ task_id: 'task-1', locked_until: lockedUntil.toISOString() }],
      ruleHistory: [
        { rule_id: 'D1_toggle_loop_lock', fired_at: t0, line: 'locked. think about what you did.', task_id: 'task-1' },
      ],
    });

    // At T+30s: still locked with 90s remaining
    const t30 = new Date('2026-11-23T12:00:30Z');
    expect(reloaded.isTaskLocked('task-1', t30)).toBe(true);
    expect(reloaded.getTaskLockRemainingMs('task-1', t30)).toBe(90_000);

    // At T+121s: auto-unlocks on its own
    const t121 = new Date('2026-11-23T12:02:01Z');
    expect(reloaded.isTaskLocked('task-1', t121)).toBe(false);
    expect(reloaded.getTaskLockRemainingMs('task-1', t121)).toBe(0);
  });

  it('hydrates cooldownUntil from server and clears automatically on expiry', () => {
    const t0 = new Date('2026-11-23T12:00:00Z');
    const cooldownUntil = new Date('2026-11-23T12:00:30Z');

    const controller = new XSessionController({ randomFn: () => 0 });
    controller.hydrateFromServer({ now: t0, cooldownUntil });

    expect(controller.getCooldownUntil(new Date('2026-11-23T12:00:10Z'))).not.toBeNull();
    expect(controller.getCooldownUntil(new Date('2026-11-23T12:00:31Z'))).toBeNull();
  });

  it('D2 bulkMarkDetector fires 2-beat nag when all 3 tasks of the day are completed within 5s', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const now = new Date('2026-11-23T14:00:05Z');
    const nag = engine.evaluate({
      events: [
        { type: 'task_completed', payload: { task_id: 't1' }, occurred_at: '2026-11-23T14:00:01Z' },
        { type: 'task_completed', payload: { task_id: 't2' }, occurred_at: '2026-11-23T14:00:03Z' },
        { type: 'task_completed', payload: { task_id: 't3' }, occurred_at: '2026-11-23T14:00:05Z' },
      ],
      state: { trust: 20, level: 1, gender: 'female', nags_enabled: true },
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });

    expect(nag?.rule_id).toBe('D2_bulk_mark');
    expect(nag?.beats).toHaveLength(2);
    expect(nag?.beats[0].text).toBe('that was fast.');
    expect(nag?.beats[1].text).toBe('Catching up on earlier work?');
  });

  it('B2 taskOverdueDetector fires when 2+ scheduled tasks are >30m overdue', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const now = new Date('2026-11-23T16:00:00Z');
    const nag = engine.evaluate({
      events: [],
      state: { trust: 20, level: 1, gender: 'male', nags_enabled: true },
      now,
      context: {
        current_screen: 'home',task_snapshot_authoritative:true,overdue_protected_ready:true,
        tasks: [
          { id: '00000000-0000-4000-8000-000000000011',occurrence_id:'00000000-0000-4000-8000-000000000021',task_revision:'00000000-0000-4000-8000-000000000031',occurrence_revision:'00000000-0000-4000-8000-000000000041',occurrence_date:'2026-11-23',duration_min:20,title: 'Gym', status: 'pending', scheduled_at: '2026-11-23T14:00:00Z' },
          { id: '00000000-0000-4000-8000-000000000012',occurrence_id:'00000000-0000-4000-8000-000000000022',task_revision:'00000000-0000-4000-8000-000000000032',occurrence_revision:'00000000-0000-4000-8000-000000000042',occurrence_date:'2026-11-23',duration_min:20,title: 'Read', status: 'pending', scheduled_at: '2026-11-23T15:00:00Z' },
        ],
        rule_history: [],
      },
    });

    expect(nag?.rule_id).toBe('B2_tasks_piling_up');
    expect(nag?.beats[0].text).toBeTruthy();
  });

  it('A3 idleDetector fires after 5+ min on Home with pending tasks and no work', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const now = new Date('2026-11-23T16:06:00Z');
    const nag = engine.evaluate({
      events: [{ type: 'app_opened', screen: 'home', occurred_at: '2026-11-23T16:00:00Z' }],
      state: { trust: 20, level: 1, gender: 'unset', nags_enabled: true },
      now,
      context: {
        current_screen: 'home',
        tasks: [{ id: 't1', title: 'Study', status: 'pending' }],
        rule_history: [],
      },
    });

    expect(nag?.rule_id).toBe('A3_idle_no_poking');
    expect(nag?.beats[0].text).toContain('Need a hand, or just looking?');
  });
});
