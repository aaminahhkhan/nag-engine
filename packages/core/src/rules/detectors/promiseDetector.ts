// packages/core/src/rules/detectors/promiseDetector.ts
// Wrapper detector that integrates promise-related event detectors into the engine.

import { Event } from '../../types';
import { promiseCreatedDetector, vowCheckinDetector } from './promiseDetectors';

export function promiseDetector(
  events: Event[],
  _state: any,
  _now: Date,
  _config: any,
  _context: any
) {
  const signals: any[] = [];
  for (const ev of events) {
    const created = promiseCreatedDetector(ev);
    if (created) {
      signals.push({ name: created.name, payload: created.payload });
    }
    const vow = vowCheckinDetector(ev);
    if (vow) {
      signals.push({ name: vow.name, payload: vow.payload });
    }
  }
  return signals;
}
