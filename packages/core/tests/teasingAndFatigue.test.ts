import { describe, expect, it } from 'vitest';
import {
  computeTeaseScore,
  DEFAULT_RULES_CONFIG,
  getTeaseTier,
  inspectTeaseFatigue,
  RulesEngine,
  XSessionController,
} from '../src';

describe('M8b Teasing Detectors, Rolling 60s Tease Score, Fatigue Tiers & Cooldown Transitions', () => {
  const baseState = { trust: 20, level: 1, gender: 'female' as const, nags_enabled: true };

  it('C4 add_delete_loop: fires after 5 adds and deletes within 5 minutes', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const now = new Date('2026-11-24T10:02:00Z');
    const events = [
      { type: 'task_created', occurred_at: '2026-11-24T10:00:10Z' },
      { type: 'task_deleted', occurred_at: '2026-11-24T10:00:30Z' },
      { type: 'task_created', occurred_at: '2026-11-24T10:01:00Z' },
      { type: 'task_deleted', occurred_at: '2026-11-24T10:01:30Z' },
      { type: 'task_created', occurred_at: '2026-11-24T10:01:58Z' },
    ];

    const nag = engine.evaluate({
      events,
      state: baseState,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(nag?.rule_id).toBe('C4_add_delete_loop');
    expect(nag?.beats[0].text).toBe('adding. deleting. adding. decide.');
  });

  it('D2 bulk_mark: 4+ tasks in 15s, <=3 all tasks in 5s, and 2h+ late catch-up no-penalty', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const now = new Date('2026-11-24T20:00:12Z');

    // 1. 4 tasks within 15s -> D2_bulk_mark
    const fourIn15s = [1, 2, 3, 4].map((i) => ({
      type: 'task_completed',
      payload: { task_id: `t${i}` },
      occurred_at: new Date(now.getTime() - (4 - i) * 3000).toISOString(),
    }));
    const nag4 = engine.evaluate({
      events: fourIn15s,
      state: baseState,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(nag4?.rule_id).toBe('D2_bulk_mark');

    // 2. Late catch-up: scheduled 3 hours ago -> D2_late_catch_up (no penalty)
    const lateTasks = [1, 2, 3, 4].map((i) => ({
      id: `t${i}`,
      title: `Task ${i}`,
      scheduled_at: '2026-11-24T16:00:00Z', // 4 hours before 20:00
    }));
    const lateNag = engine.evaluate({
      events: fourIn15s,
      state: baseState,
      now,
      context: { current_screen: 'home', tasks: lateTasks, rule_history: [] },
    });
    expect(lateNag?.rule_id).toBe('D2_late_catch_up');
    expect(lateNag?.beats[0].text).toBe('late marking. i noticed.');
  });

  it('D3 mark_then_undo: bulk mark followed by 3 undos within 2 minutes', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const now = new Date('2026-11-24T14:01:00Z');
    const events = [
      { type: 'task_completed', payload: { task_id: 't1' }, occurred_at: '2026-11-24T14:00:01Z' },
      { type: 'task_completed', payload: { task_id: 't2' }, occurred_at: '2026-11-24T14:00:03Z' },
      { type: 'task_completed', payload: { task_id: 't3' }, occurred_at: '2026-11-24T14:00:05Z' },
      { type: 'task_completed', payload: { task_id: 't4' }, occurred_at: '2026-11-24T14:00:07Z' },
      { type: 'task_uncompleted', payload: { task_id: 't1' }, occurred_at: '2026-11-24T14:00:30Z' },
      { type: 'task_uncompleted', payload: { task_id: 't2' }, occurred_at: '2026-11-24T14:00:45Z' },
      { type: 'task_uncompleted', payload: { task_id: 't3' }, occurred_at: '2026-11-24T14:00:58Z' },
    ];

    const nag = engine.evaluate({
      events,
      state: baseState,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(nag?.rule_id).toBe('D3_mark_then_undo');
    expect(nag?.beats[0].text).toBe('A few of those marks came back off.');
  });

  it('D4 undo_after_praise: undo within 20s of I2 rare praise fires D4', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const praiseTime = new Date('2026-11-24T15:00:00Z');
    const now = new Date('2026-11-24T15:00:12Z');

    const nag = engine.evaluate({
      events: [
        { type: 'task_uncompleted', payload: { task_id: 't1' }, occurred_at: now.toISOString() },
      ],
      state: { ...baseState, trust: 30 },
      now,
      context: {
        current_screen: 'home',
        tasks: [],
        rule_history: [{ rule_id: 'I2_rare_praise', fired_at: praiseTime, line: '...good.' }],
      },
    });
    expect(nag?.rule_id).toBe('D4_undo_after_praise');
    expect(nag?.beats[0].text).toBe('That completion was just undone. Was the earlier mark a mistake?');
    expect(nag?.line_id).toBe('D4_wary:0');
  });

  it('A3 idle_teasing: warns at 5 min and closes at 10 min when idle with pokes/toggles', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const openEvents = [
      { type: 'app_opened', occurred_at: '2026-11-24T10:00:00Z' },
      { type: 'x_poked', occurred_at: '2026-11-24T10:02:00Z' },
    ];

    // At 5 min -> warn
    const warnNag = engine.evaluate({
      events: openEvents,
      state: baseState,
      now: new Date('2026-11-24T10:05:10Z'),
      context: { current_screen: 'home', tasks: [{id:'t1',title:'Read',status:'pending'}], rule_history: [] },
    });
    expect(warnNag?.rule_id).toBe('A3_idle_teasing_warn');
    expect(warnNag?.beats[0].text).toBe('We’ve been fiddling with this for a while. Take a moment?');

    // At 10 min -> close
    const closeNag = engine.evaluate({
      events: [...openEvents,
        {type:'x_poked',occurred_at:'2026-11-24T10:08:00Z'},
        {type:'x_poked',occurred_at:'2026-11-24T10:09:00Z'},
        {type:'x_poked',occurred_at:'2026-11-24T10:10:00Z'}],
      state: baseState,
      now: new Date('2026-11-24T10:10:10Z'),
      context: { current_screen: 'home', tasks: [{id:'t1',title:'Read',status:'pending'}], rule_history: [] },
    });
    expect(closeNag?.rule_id).toBe('A3_idle_teasing_close');
    expect(closeNag?.beats[0].text).toBe('Okay. I’m stepping away for a bit.');
  });

  it('rolling 60s tease_score: poke past 6 = 1pt, toggle loop = 2pt, add/delete = 2pt, mark_then_undo = 3pt; locks at 6, shuts down at 10', () => {
    const now = new Date('2026-11-24T12:00:50Z');

    // 8 pokes (2 pts) + add/delete loop (2 pts) + 3 flips on task-1 (2 pts) = 6 points -> Marking lock!
    const events6: any[] = [];
    for (let i = 0; i < 8; i++) {
      events6.push({ type: 'x_poked', occurred_at: new Date(now.getTime() - (40 - i) * 1000).toISOString() });
    }
    events6.push(
      { type: 'task_created', occurred_at: new Date(now.getTime() - 25_000).toISOString() },
      { type: 'task_deleted', occurred_at: new Date(now.getTime() - 22_000).toISOString() },
      { type: 'task_created', occurred_at: new Date(now.getTime() - 19_000).toISOString() },
      { type: 'task_deleted', occurred_at: new Date(now.getTime() - 16_000).toISOString() },
      { type: 'task_created', occurred_at: new Date(now.getTime() - 13_000).toISOString() },
      { type: 'task_completed', payload: { task_id: 't1', task_title: 'Gym' }, occurred_at: new Date(now.getTime() - 6_000).toISOString() },
      { type: 'task_uncompleted', payload: { task_id: 't1', task_title: 'Gym' }, occurred_at: new Date(now.getTime() - 4_000).toISOString() },
      { type: 'task_completed', payload: { task_id: 't1', task_title: 'Gym' }, occurred_at: new Date(now.getTime() - 1_000).toISOString() }
    );

    const score6 = computeTeaseScore(events6, now, DEFAULT_RULES_CONFIG);
    expect(score6.pokePoints).toBe(2);
    expect(score6.addDeletePoints).toBe(2);
    expect(score6.toggleLoopPoints).toBe(2);
    expect(score6.score).toBe(6);
    expect(score6.shouldLockMarking).toBe(true);
    expect(score6.shouldShutdown).toBe(false);

    const engine = new RulesEngine({ randomFn: () => 0 });
    const lockNag = engine.evaluate({
      events: events6,
      state: baseState,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(lockNag?.rule_id).toBe('D1_toggle_loop_lock');

    // Add 4 more pokes (+4 pts -> 10 points total) -> Shutdown (F1)!
    for (let i = 0; i < 4; i++) {
      events6.push({ type: 'x_poked', occurred_at: new Date(now.getTime() - 500 + i * 100).toISOString() });
    }
    const score10 = computeTeaseScore(events6, now, DEFAULT_RULES_CONFIG);
    expect(score10.score).toBe(10);
    expect(score10.shouldShutdown).toBe(true);

    const shutNag = engine.evaluate({
      events: events6,
      state: baseState,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(shutNag?.rule_id).toBe('F1_tease_shutdown');
    expect(shutNag?.beats[0].text).toBe('Enough. I’m taking a break.');

    // If tripped again within 10 minutes of returning from cooldown -> uses F1_back_too_soon ("already?")
    const backTooSoonNag = engine.evaluate({
      events: events6,
      state: baseState,
      now,
      context: {
        current_screen: 'home',
        tasks: [],
        last_cooldown_ended_at: new Date(now.getTime() - 180_000), // 3 min ago
        rule_history: [],
      },
    });
    expect(backTooSoonNag?.rule_id).toBe('F1_tease_shutdown');
    expect(backTooSoonNag?.beats[0].text).toBe('Already?');
  });

  it('fatigue tiers (fresh, tired, exhausted, done), 3-clean-day recovery, and fatigue pool routing', () => {
    const now = new Date('2026-11-24T12:00:00Z');
    const MS_DAY = 86_400_000;

    // Seed 6 tease days on days -9..-4, followed by 3 clean days (-3, -2, -1)
    // Base tier for 6 tease days = 'exhausted'; 3 clean days steps it down to 'tired'!
    const events: any[] = [];
    for (let d = 4; d <= 9; d++) {
      events.push({
        type: 'shutdown_started',
        occurred_at: new Date(now.getTime() - d * MS_DAY).toISOString(),
      });
    }

    const info = inspectTeaseFatigue(events, now);
    expect(info.baseTier).toBe('exhausted');
    expect(info.cleanConsecutiveDays).toBeGreaterThanOrEqual(3);
    expect(info.recovered).toBe(true);
    expect(info.effectiveTier).toBe('tired');
    expect(getTeaseTier(events, now)).toBe('tired');

    // On app_opened, fatigue_recovery fires
    const controller = new XSessionController({ randomFn: () => 0 });
    controller.hydrateFromServer({ events, now });
    const recNag = controller.recordAppOpened({
      now,
      screen: 'home',
      state: baseState,
      tasks: [],
    });
    expect(recNag?.rule_id).toBe('Fatigue_recovery');
    expect(recNag?.beats[0].text).toBe('It’s been calmer lately. Nice.');
  });
});
