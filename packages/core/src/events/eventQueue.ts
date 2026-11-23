export type EventType =
  | 'app_opened'
  | 'app_closed'
  | 'screen_viewed'
  | 'x_poked'
  | 'task_created'
  | 'task_edited'
  | 'task_deleted'
  | 'task_completed'
  | 'task_uncompleted'
  | 'task_rescheduled'
  | 'prayer_marked'
  | 'prayer_unmarked'
  | 'promise_created'
  | 'promise_deleted'
  | 'achievement_claimed'
  | 'nag_shown'
  | 'nag_dismissed';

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
  private isFlushing = false;

  constructor(options: {
    storage: QueueStorage;
    storageKey?: string;
    sender: EventSender;
  }) {
    this.storage = options.storage;
    this.storageKey = options.storageKey ?? '@lifequest/event_queue';
    this.sender = options.sender;
  }

  async getQueue(): Promise<QueuedEvent[]> {
    const data = await this.storage.getItem(this.storageKey);
    if (!data) return [];
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private async saveQueue(queue: QueuedEvent[]): Promise<void> {
    await this.storage.setItem(this.storageKey, JSON.stringify(queue));
  }

  async enqueue(event: Omit<QueuedEvent, 'attempts'>): Promise<QueuedEvent> {
    const queue = await this.getQueue();
    const existing = queue.find((e) => e.client_event_id === event.client_event_id);
    if (existing) {
      return existing;
    }

    const queuedEvent: QueuedEvent = {
      ...event,
      attempts: 0,
    };
    queue.push(queuedEvent);
    await this.saveQueue(queue);
    return queuedEvent;
  }

  async flush(): Promise<{ sent: number; failed: number; remaining: number }> {
    if (this.isFlushing) {
      const queue = await this.getQueue();
      return { sent: 0, failed: 0, remaining: queue.length };
    }

    this.isFlushing = true;
    let sent = 0;
    let failed = 0;

    try {
      const queue = await this.getQueue();

      while (queue.length > 0) {
        const currentEvent = queue[0];
        try {
          currentEvent.attempts = (currentEvent.attempts ?? 0) + 1;
          await this.sender(currentEvent);
          queue.shift();
          await this.saveQueue(queue);
          sent++;
        } catch (err) {
          await this.saveQueue(queue);
          failed++;
          break;
        }
      }

      return { sent, failed, remaining: queue.length };
    } finally {
      this.isFlushing = false;
    }
  }

  async clear(): Promise<void> {
    await this.saveQueue([]);
  }
}
