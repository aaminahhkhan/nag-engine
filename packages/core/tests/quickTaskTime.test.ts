import { describe, expect, it } from 'vitest';
import { quickTaskTime } from '../src/notifications/studyReminders';

describe('quick task wall time', () => {
  it('uses the selected profile zone and the minute sent to the task API', () => {
    const now = new Date('2026-12-10T11:00:20Z');
    const at = Date.parse('2026-12-10T11:02:00Z');
    expect(quickTaskTime(now, 'Asia/Karachi')).toEqual({ at, day: '2026-12-10', time: '16:02' });
    expect(quickTaskTime(now, 'Asia/Kathmandu')).toEqual({ at, day: '2026-12-10', time: '16:47' });
  });

  it('does not wrap tomorrow into today’s task', () => {
    expect(quickTaskTime(new Date('2026-12-10T18:59:20Z'), 'Asia/Karachi')).toEqual({ error: 'tomorrow' });
  });

  it('handles a DST gap and refuses a repeated wall minute', () => {
    expect(quickTaskTime(new Date('2026-03-08T09:59:20Z'), 'America/Los_Angeles')).toMatchObject({ time: '03:01' });
    for (const hour of ['08', '09']) {
      expect(quickTaskTime(new Date(`2026-11-01T${hour}:16:00Z`), 'America/Los_Angeles')).toEqual({ error: 'ambiguous' });
    }
  });

  it('does not fall back to the device clock with an invalid profile zone', () => {
    expect(quickTaskTime(new Date(), 'invalid-zone')).toEqual({ error: 'invalid' });
  });
});
