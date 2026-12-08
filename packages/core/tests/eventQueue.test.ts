import { describe, expect, it, vi } from 'vitest';
import { EventQueue, QueueStorage, QueuedEvent } from '../src/events/eventQueue';

class MemoryStorage implements QueueStorage {
  private data: Record<string, string> = {};

  async getItem(key: string): Promise<string | null> {
    return this.data[key] ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.data[key] = value;
  }
}

describe('EventQueue', () => {
  it('enqueues and flushes events in FIFO order', async () => {
    const storage = new MemoryStorage();
    const sentEvents: QueuedEvent[] = [];
    const sender = vi.fn(async (event: QueuedEvent) => {
      sentEvents.push(event);
      return { logged: true };
    });

    const queue = new EventQueue({ storage, sender });

    await queue.enqueue({
      client_event_id: 'id-1',
      type: 'app_opened',
      payload: { first: true },
      screen: 'splash',
      occurred_at: '2026-11-23T00:00:00.000Z',
    });

    await queue.enqueue({
      client_event_id: 'id-2',
      type: 'screen_viewed',
      payload: { screen: 'home' },
      screen: 'home',
      occurred_at: '2026-11-23T00:00:01.000Z',
    });

    await queue.enqueue({
      client_event_id: 'id-3',
      type: 'x_poked',
      payload: {},
      screen: 'home',
      occurred_at: '2026-11-23T00:00:02.000Z',
    });

    expect(await queue.getQueue()).toHaveLength(3);

    const result = await queue.flush();
    expect(result.sent).toBe(3);
    expect(result.failed).toBe(0);
    expect(result.remaining).toBe(0);

    expect(sentEvents.map((e) => e.client_event_id)).toEqual(['id-1', 'id-2', 'id-3']);
    expect(await queue.getQueue()).toHaveLength(0);
  });

  it('retries with the exact same client_event_id after failure and maintains ordering', async () => {
    const storage = new MemoryStorage();
    const sentIds: string[] = [];
    let shouldFail = true;

    const sender = vi.fn(async (event: QueuedEvent) => {
      sentIds.push(event.client_event_id);
      if (event.client_event_id === 'id-fail' && shouldFail) {
        throw new Error('Network offline');
      }
      return { logged: true };
    });

    const queue = new EventQueue({ storage, sender });

    await queue.enqueue({
      client_event_id: 'id-success',
      type: 'task_created',
      payload: { title: 'Do laundry' },
      screen: 'tasks',
      occurred_at: '2026-11-23T00:00:00.000Z',
    });

    await queue.enqueue({
      client_event_id: 'id-fail',
      type: 'task_edited',
      payload: { title: 'Do laundry now' },
      screen: 'tasks',
      occurred_at: '2026-11-23T00:00:01.000Z',
    });

    await queue.enqueue({
      client_event_id: 'id-later',
      type: 'task_deleted',
      payload: {},
      screen: 'tasks',
      occurred_at: '2026-11-23T00:00:02.000Z',
    });

    // First flush attempt: id-success succeeds, id-fail throws, id-later not sent yet
    const result1 = await queue.flush();
    expect(result1.sent).toBe(1);
    expect(result1.failed).toBe(1);
    expect(result1.remaining).toBe(2);

    expect(sentIds).toEqual(['id-success', 'id-fail']);

    const remainingEvents = await queue.getQueue();
    expect(remainingEvents[0].client_event_id).toBe('id-fail');
    expect(remainingEvents[0].attempts).toBe(1);
    expect(remainingEvents[1].client_event_id).toBe('id-later');

    // Network recovers, second flush attempt
    shouldFail = false;
    const result2 = await queue.flush();
    expect(result2.sent).toBe(2);
    expect(result2.failed).toBe(0);
    expect(result2.remaining).toBe(0);

    // id-fail was retried with the exact same id-fail
    expect(sentIds).toEqual(['id-success', 'id-fail', 'id-fail', 'id-later']);
    expect(await queue.getQueue()).toHaveLength(0);
  });

  it('does not duplicate queued events with the same client_event_id', async () => {
    const storage = new MemoryStorage();
    const sender = vi.fn(async () => ({ logged: true }));
    const queue = new EventQueue({ storage, sender });

    await queue.enqueue({
      client_event_id: 'same-id',
      type: 'x_poked',
      payload: { count: 1 },
      screen: 'home',
      occurred_at: '2026-11-23T00:00:00.000Z',
    });

    await queue.enqueue({
      client_event_id: 'same-id',
      type: 'x_poked',
      payload: { count: 2 },
      screen: 'home',
      occurred_at: '2026-11-23T00:00:01.000Z',
    });

    const events = await queue.getQueue();
    expect(events).toHaveLength(1);
    expect(events[0].client_event_id).toBe('same-id');
    expect(events[0].payload).toEqual({ count: 1 });

    await queue.flush();
    expect(sender).toHaveBeenCalledTimes(1);
  });

  it('preserves every rapid action and deduplicates concurrent retries', async () => {
    const sender = vi.fn(async () => ({ logged: true }));
    const queue = new EventQueue({ storage: new MemoryStorage(), sender });
    const tap = (id: string) => ({
      client_event_id: id, type: 'x_poked' as const, payload: {}, screen: 'home',
      occurred_at: '2026-11-23T10:00:00Z',
    });
    await Promise.all([
      ...Array.from({ length: 12 }, (_, n) => queue.enqueue(tap(String(n)))),
      queue.enqueue(tap('0')),
    ]);
    expect((await queue.getQueue()).map((e) => e.client_event_id)).toEqual(
      Array.from({ length: 12 }, (_, n) => String(n))
    );
    await Promise.all([queue.flush(), queue.flush()]);
    expect(sender).toHaveBeenCalledTimes(12);
  });

  it.each([true, false])('keeps new actions while a send is pending (success: %s)', async (success) => {
    let resume!: () => void;
    let started!: () => void;
    const sending = new Promise<void>((resolve) => { started = resolve; });
    const pause = new Promise<void>((resolve) => { resume = resolve; });
    const queue = new EventQueue({
      storage: new MemoryStorage(),
      sender: async (event) => {
        if (event.client_event_id === 'first') {
          started();
          await pause;
          if (!success) throw new Error('offline');
        }
        return { logged: true };
      },
    });
    const tap = (id: string) => ({
      client_event_id: id, type: 'x_poked' as const, payload: {}, screen: 'home',
      occurred_at: '2026-11-23T10:00:00Z',
    });
    await queue.enqueue(tap('first'));
    const flush = queue.flush();
    await sending;
    await queue.enqueue(tap('second'));
    expect(await queue.getQueue()).toHaveLength(2);
    resume();
    expect(await flush).toEqual(success
      ? { sent: 2, failed: 0, remaining: 0 }
      : { sent: 0, failed: 1, remaining: 2 });
    expect((await queue.getQueue()).map((e) => e.client_event_id)).toEqual(success ? [] : ['first', 'second']);
  });

  it('persists queue across instances', async () => {
    const storage = new MemoryStorage();
    const sender = vi.fn(async () => ({ logged: true }));

    const queue1 = new EventQueue({ storage, sender });
    await queue1.enqueue({
      client_event_id: 'persisted-id',
      type: 'app_closed',
      payload: {},
      screen: 'home',
      occurred_at: '2026-11-23T00:00:00.000Z',
    });

    // Reconstruct new instance with same storage
    const queue2 = new EventQueue({ storage, sender });
    const pending = await queue2.getQueue();
    expect(pending).toHaveLength(1);
    expect(pending[0].client_event_id).toBe('persisted-id');

    await queue2.flush();
    expect(await queue2.getQueue()).toHaveLength(0);
  });
});
