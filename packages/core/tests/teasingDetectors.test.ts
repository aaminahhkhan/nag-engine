import { Engine } from '../../src/engine';
import { addDeleteLoopDetector, bulkMarkDetector, markThenUndoDetector, undoAfterPraiseDetector, idleTeasingDetector, computeTeaseScore } from '../../src/rules/detectors/teasingDetectors';
import { vi } from 'vitest';

/** Simple mock engine with minimal needed props */
function mockEngine(overrides = {}) {
  const base = {
    events: [] as any[],
    config: {
      add_delete_loop_limit: 5,
      add_delete_loop_window_seconds: 300,
      bulk_mark_min_tasks: 4,
      bulk_mark_window_seconds: 15,
      bulk_mark_all_window_seconds: 5,
      mark_then_undo_count: 3,
      mark_then_undo_window_seconds: 120,
      idle_tease_warn_seconds: 300,
      idle_tease_close_seconds: 600,
      tease_score_window_seconds: 60,
      tease_score_lock_threshold: 6,
      tease_score_shutdown_threshold: 10,
    },
    state: {
      idleWarned: false,
      idleClosed: false,
      locked: false,
      shutdown: false,
    },
    emit: vi.fn(),
    callRpc: vi.fn(),
    sessionStartTime: new Date(),
    lastEventId: '11111111-1111-1111-1111-111111111111',
    currentDayTaskCount: () => 5,
  } as any;
  return { ...base, ...overrides };
}

test('addDeleteLoopDetector emits when threshold reached', () => {
  const engine = mockEngine();
  // simulate 5 adds and 5 deletes within 5 min
  const now = new Date();
  for (let i = 0; i < 5; i++) {
    engine.events.push({ event_type: 'task_created', created_at: now.toISOString() });
    engine.events.push({ event_type: 'task_deleted', created_at: now.toISOString() });
  }
  addDeleteLoopDetector(engine);
  expect(engine.emit).toHaveBeenCalledWith(expect.objectContaining({ event_type: 'add_delete_loop' }));
});

test('bulkMarkDetector emits bulk_mark when enough marks', () => {
  const engine = mockEngine();
  const now = new Date();
  for (let i = 0; i < 4; i++) {
    engine.events.push({ event_type: 'task_marked', created_at: now.toISOString() });
  }
  bulkMarkDetector(engine);
  expect(engine.emit).toHaveBeenCalledWith(expect.objectContaining({ event_type: 'bulk_mark' }));
});

test('computeTeaseScore triggers lock and shutdown', () => {
  const engine = mockEngine();
  const now = new Date();
  // generate events to reach score 10 (e.g., 4 pokes + 3 toggles + 1 add_delete_loop)
  for (let i = 0; i < 4; i++) {
    engine.events.push({ event_type: 'poke', created_at: now.toISOString() });
  }
  for (let i = 0; i < 3; i++) {
    engine.events.push({ event_type: 'toggle', created_at: now.toISOString() });
  }
  engine.events.push({ event_type: 'add_delete_loop', created_at: now.toISOString() });
  computeTeaseScore(engine);
  expect(engine.emit).toHaveBeenCalledWith(expect.objectContaining({ event_type: 'task_locked' }));
  expect(engine.emit).toHaveBeenCalledWith(expect.objectContaining({ event_type: 'shutdown_started' }));
  expect(engine.callRpc).toHaveBeenCalledWith('start_cooldown', expect.any(Object));
});
