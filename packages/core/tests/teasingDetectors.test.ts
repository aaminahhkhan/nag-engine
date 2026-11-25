import { expect, test } from 'vitest';
import {
  addDeleteLoopDetector,
  bulkMarkDetector,
  computeTeaseScore,
  DEFAULT_RULES_CONFIG,
  RulesEngine,
  type Event,
} from '../src';

const baseState = { trust: 20, level: 1, gender: 'female' as const, nags_enabled: true };

test('addDeleteLoopDetector emits when threshold reached', () => {
  const now = new Date('2026-11-24T10:02:00Z');
  const events: Event[] = [];
  for (let i = 0; i < 5; i++) {
    events.push({ type: 'task_created', occurred_at: new Date(now.getTime() - (10 - i) * 1000).toISOString() });
    events.push({ type: 'task_deleted', occurred_at: new Date(now.getTime() - (5 - i) * 1000).toISOString() });
  }
  const signals = addDeleteLoopDetector(events, baseState, now, DEFAULT_RULES_CONFIG, {
    current_screen: 'home',
    tasks: [],
  });
  expect(signals).toHaveLength(1);
  expect(signals[0].detector).toBe('add_delete_loop');
});

test('bulkMarkDetector emits bulk_mark when enough marks', () => {
  const now = new Date('2026-11-24T10:02:00Z');
  const events: Event[] = [];
  for (let i = 0; i < 4; i++) {
    events.push({
      type: 'task_completed',
      payload: { task_id: `t${i + 1}` },
      occurred_at: new Date(now.getTime() - (4 - i) * 2000).toISOString(),
    });
  }
  const signals = bulkMarkDetector(events, baseState, now, DEFAULT_RULES_CONFIG, {
    current_screen: 'home',
    tasks: [],
  });
  expect(signals).toHaveLength(1);
  expect(signals[0].detector).toBe('bulk_mark');
});

test('computeTeaseScore triggers lock and shutdown', () => {
  const now = new Date('2026-11-24T10:02:00Z');
  const events: Event[] = [];
  // 10 pokes (4 past 6 = +4 pts), toggle loop (+2 pts), add/delete loop (+2 pts), 2 more pokes (+2 pts) -> 10 pts
  for (let i = 0; i < 12; i++) {
    events.push({ type: 'x_poked', occurred_at: new Date(now.getTime() - (20 - i) * 1000).toISOString() });
  }
  events.push(
    { type: 'task_completed', payload: { task_id: 't1' }, occurred_at: new Date(now.getTime() - 9000).toISOString() },
    { type: 'task_uncompleted', payload: { task_id: 't1' }, occurred_at: new Date(now.getTime() - 8000).toISOString() },
    { type: 'task_completed', payload: { task_id: 't1' }, occurred_at: new Date(now.getTime() - 7000).toISOString() },
  );
  for (let i = 0; i < 3; i++) {
    events.push({ type: 'task_created', occurred_at: new Date(now.getTime() - 6000 + i * 500).toISOString() });
    events.push({ type: 'task_deleted', occurred_at: new Date(now.getTime() - 4000 + i * 500).toISOString() });
  }

  const breakdown = computeTeaseScore(events, now, DEFAULT_RULES_CONFIG);
  expect(breakdown.score).toBeGreaterThanOrEqual(10);
  expect(breakdown.shouldLockMarking).toBe(true);
  expect(breakdown.shouldShutdown).toBe(true);

  const engine = new RulesEngine({ randomFn: () => 0 });
  const nag = engine.evaluate({
    events,
    state: baseState,
    now,
    context: { current_screen: 'home', tasks: [], rule_history: [] },
  });
  expect(nag?.rule_id).toBe('F1_tease_shutdown');
});
