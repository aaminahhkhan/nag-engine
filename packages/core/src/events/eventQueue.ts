export const EVENT_TYPES = [
  'app_opened',
  'app_closed',
  'screen_viewed',
  'x_poked',
  'task_created',
  'task_edited',
  'task_deleted',
  'task_completed',
  'task_uncompleted',
  'task_rescheduled',
  'prayer_marked',
  'prayer_unmarked',
  'promise_created',
  'promise_deleted',
  'achievement_claimed',
  'nag_shown',
  'nag_dismissed',
] as const;
export type EventType = typeof EVENT_TYPES[number];

export interface QueuedEvent {
  client_event_id: string;
  type: EventType;
  payload: Record<string, unknown>;
  screen: string;
  occurred_at: string;
  attempts?: number;
}

export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type EventSender = (event: QueuedEvent) => Promise<{ logged: boolean }>;

export class EventQueue {
  private storage: QueueStorage;
  private storageKey: string;
  private sender: EventSender;
  private activeFlush: ReturnType<EventQueue['drain']> | null = null;
  private mutations: Promise<void> = Promise.resolve();
  private generation = 0;
  private strictStorage: boolean;

  private mutate<T>(work: () => Promise<T>): Promise<T> {
    const result = this.mutations.then(work);
    this.mutations = result.then(() => {}, () => {});
    return result;
  }

  constructor(options: {
    storage: QueueStorage;
    storageKey?: string;
    sender: EventSender;
    strictStorage?: boolean;
  }) {
    this.storage = options.storage;
    this.storageKey = options.storageKey ?? '@lifequest/event_queue';
    this.sender = options.sender;
    this.strictStorage = options.strictStorage ?? false;
  }

  async getQueue(): Promise<QueuedEvent[]> {
    const data = await this.storage.getItem(this.storageKey);
    if (!data) return [];
    try {
      const parsed = JSON.parse(data);
      if(this.strictStorage && (!Array.isArray(parsed)||!parsed.every(event=>event && typeof event==='object' &&
        typeof event.client_event_id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(event.client_event_id) &&
        EVENT_TYPES.includes(event.type) && typeof event.screen==='string' && typeof event.occurred_at==='string' &&
        !Number.isNaN(Date.parse(event.occurred_at)) && event.payload && typeof event.payload==='object' && !Array.isArray(event.payload) &&
        (event.attempts===undefined || (Number.isSafeInteger(event.attempts)&&event.attempts>=0)))))throw new Error('Unreadable saved event queue');
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      if(this.strictStorage)throw error;
      return [];
    }
  }

  private async saveQueue(queue: QueuedEvent[]): Promise<void> {
    await this.storage.setItem(this.storageKey, JSON.stringify(queue));
  }

  async enqueue(event: Omit<QueuedEvent, 'attempts'>): Promise<QueuedEvent> {
    return this.mutate(async () => {
      const queue = await this.getQueue();
      const existing = queue.find((e) => e.client_event_id === event.client_event_id);
      if (existing) return existing;

      const queuedEvent: QueuedEvent = { ...event, attempts: 0 };
      await this.saveQueue([...queue, queuedEvent]);
      return queuedEvent;
    });
  }

  flush(): Promise<{ sent: number; failed: number; remaining: number }> {
    if (this.activeFlush) return this.activeFlush;

    const run = this.drain().finally(() => {
      if (this.activeFlush === run) this.activeFlush = null;
    });
    this.activeFlush = run;
    return run;
  }

  private async drain(): Promise<{ sent: number; failed: number; remaining: number }> {
    let sent = 0;
    while (true) {
      const head = await this.mutate(async () => {
        const [event, ...rest] = await this.getQueue();
        if (!event) {
          // Release while still serialized so an enqueue can start a fresh drain.
          this.activeFlush = null;
          return null;
        }
        const attempted = { ...event, attempts: (event.attempts ?? 0) + 1 };
        await this.saveQueue([attempted, ...rest]);
        return { event: attempted, generation: this.generation };
      });
      if (!head) return { sent, failed: 0, remaining: 0 };

      try {
        // Never hold the storage lock while waiting on the network.
        await this.sender(head.event);
      } catch {
        const remaining = await this.mutate(async () => {
          const pending = await this.getQueue();
          this.activeFlush = null;
          return pending.length;
        });
        return { sent, failed: 1, remaining };
      }

      await this.mutate(async () => {
        if (head.generation !== this.generation) return;
        const pending = await this.getQueue();
        // Read the current queue instead of overwriting actions captured during the send.
        await this.saveQueue(pending.filter((e) => e.client_event_id !== head.event.client_event_id));
      });
      sent++;
    }
  }

  async clear(): Promise<void> {
    await this.mutate(async () => {
      await this.saveQueue([]);
      this.generation++;
    });
  }
}
