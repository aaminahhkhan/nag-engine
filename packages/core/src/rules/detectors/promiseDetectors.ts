// packages/core/src/rules/detectors/promiseDetectors.ts
// Detects promise-related events for the engine.

import { Event } from '../../types';

/**
 * Detects creation of a promise. The RPC `create_promise` should emit an event
 * named `promise_created` with payload containing `promise_id`, `check_type`
 * and the original `client_event_id` so rules can react (e.g., G2).
 */
export function promiseCreatedDetector(event: Event) {
  if (event.name === 'rpc.create_promise' && event.payload?.promise_id) {
    return {
      name: 'promise_created',
      payload: {
        promise_id: event.payload.promise_id,
        check_type: event.payload.check_type,
        client_event_id: event.payload.client_event_id,
      },
    };
  }
  return null;
}

/**
 * Detects vow check‑in events. The RPC `vow_checkin` emits `vow_checked_in`.
 */
export function vowCheckinDetector(event: Event) {
  if (event.name === 'rpc.vow_checkin' && event.payload?.promise_id) {
    return {
      name: 'vow_checked_in',
      payload: {
        promise_id: event.payload.promise_id,
        kept: event.payload.kept,
        client_event_id: event.payload.client_event_id,
      },
    };
  }
  return null;
}

export const promiseDetectors = [promiseCreatedDetector, vowCheckinDetector];
