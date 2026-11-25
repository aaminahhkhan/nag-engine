import { describe, expect, it } from 'vitest';
import {
  computeAddOffsetMinutes,
  computeOffsetToNextPrayer,
  computeOffsetToTomorrow0005,
  DevClock,
  formatDevClockBanner,
} from '../src';

describe('T1 DevClock helper', () => {
  it('applies offset minutes to real time and formats banner only when non-zero', () => {
    const base = new Date('2026-11-25T10:00:00Z');
    const clock = new DevClock(0);
    expect(clock.isShifted()).toBe(false);
    expect(clock.formatBanner()).toBeNull();
    expect(clock.now(base).toISOString()).toBe('2026-11-25T10:00:00.000Z');

    clock.setOffsetMinutes(90);
    expect(clock.isShifted()).toBe(true);
    expect(clock.formatBanner()).toBe('DEV CLOCK +1h 30m');
    expect(clock.now(base).toISOString()).toBe('2026-11-25T11:30:00.000Z');

    expect(formatDevClockBanner(1440)).toBe('DEV CLOCK +1d');
    expect(formatDevClockBanner(-15)).toBe('DEV CLOCK -15m');
    expect(computeAddOffsetMinutes(60, 1440)).toBe(1500);
  });

  it('computes offset to next prayer and just before next prayer', () => {
    const realNow = new Date('2026-11-25T10:00:00Z');
    const prayers = [
      { window_start: '2026-11-25T05:00:00Z' },
      { window_start: '2026-11-25T12:00:00Z' },
      { window_start: '2026-11-25T15:30:00Z' },
    ];

    // To next prayer (12:00 + 1 min = 12:01 -> +121 min)
    expect(computeOffsetToNextPrayer(realNow, 0, prayers, 0)).toBe(121);
    // Just before next prayer (12:00 - 2 min = 11:58 -> +118 min)
    expect(computeOffsetToNextPrayer(realNow, 0, prayers, 2)).toBe(118);
  });

  it('computes offset to tomorrow 00:05 in the user timezone', () => {
    // 2026-11-25 18:00 UTC = 23:00 Asia/Karachi -> 65 min until 00:05 tomorrow
    const realNow = new Date('2026-11-25T18:00:00Z');
    expect(computeOffsetToTomorrow0005(realNow, 0, 'Asia/Karachi')).toBe(65);
  });
});
