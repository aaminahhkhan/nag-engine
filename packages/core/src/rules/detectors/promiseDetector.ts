import { Detector, Signal } from '../types';

const RECENT_PROMISE_WINDOW_MS = 30_000;

/**
 * Detects promise lifecycle events (promise_created / promise_broken)
 * and emits `promise_event` signals for G1-G5 rules.
 */
export const promiseDetector: Detector = (events, _state, now) => {
  const nowMs = now.getTime();
  const recent = events
    .filter((ev) => {
      if (ev.type !== 'promise_created' && ev.type !== 'promise_broken') {
        return false;
      }
      const evMs = new Date(ev.occurred_at).getTime();
      return evMs <= nowMs && nowMs - evMs <= RECENT_PROMISE_WINDOW_MS;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (recent.length === 0) return [];

  const latest = recent[0];
  const payload = latest.payload ?? {};
  const thing = typeof payload.text === 'string' ? payload.text : '';

  let kind: 'too_many' | 'broken' | 'several' | 'after_drop' | 'single';
  if (latest.type === 'promise_broken') {
    kind = 'broken';
  } else if (Boolean(payload.refused_too_many)) {
    kind = 'too_many';
  } else if (Number(payload.recent_created_count ?? 1) >= 3) {
    kind = 'several';
  } else if (Boolean(payload.after_trust_drop)) {
    kind = 'after_drop';
  } else {
    kind = 'single';
  }

  const signal: Signal = {
    id: `promise_${kind}_${new Date(latest.occurred_at).getTime()}`,
    detector: 'promise_event',
    data: {
      kind,
      thing,
    },
    confidence: 1.0,
    occurred_at: new Date(latest.occurred_at),
  };

  return [signal];
};
