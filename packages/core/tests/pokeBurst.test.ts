import { afterEach, describe, expect, it, vi } from 'vitest';
import { PokeBurst, XSessionController } from '../src';

afterEach(() => vi.useRealTimers());

describe('X poke pacing', () => {
  it('answers a single tap promptly, then answers a rapid burst only once', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
    const controller = new XSessionController({ randomFn: () => 0 });
    const state = { trust: 20, level: 1, gender: 'unset' as const, intensity: 2, nags_enabled: true };
    const speak = vi.fn((taps: Date[]) => controller.recordPokeBurst({
      taps, now: new Date(), screen: 'home', state, tasks: [],
    }));
    const group = new PokeBurst(speak);

    group.add(new Date());
    vi.advanceTimersByTime(360);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.results[0].value?.rule_id).toBe('A1_poke_flat');

    for (let i = 0; i < 5; i++) {
      group.add(new Date());
      vi.advanceTimersByTime(50);
    }
    expect(speak).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(360);
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak.mock.calls[1][0]).toHaveLength(5);
    expect(speak.mock.results[1].value?.rule_id).toBe('A1_poke_annoyed');
  });

  it('answers even when tapping continues, and drops a pending reply when leaving', () => {
    vi.useFakeTimers();
    const speak = vi.fn();
    const group = new PokeBurst<number>(speak);
    for (let i = 0; i < 5; i++) {
      group.add(i);
      vi.advanceTimersByTime(200);
    }
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith([0, 1, 2, 3, 4]);
    group.add(5);
    group.cancel();
    vi.advanceTimersByTime(1000);
    expect(speak).toHaveBeenCalledTimes(1);
  });
});
