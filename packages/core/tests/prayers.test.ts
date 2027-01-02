import { describe, expect, it } from 'vitest';
import {
  buildDefaultPrayerWindows,
  getPrayerTimingState,
  PRAYER_ORDER,
  RulesEngine,
  XSessionController,
} from '../src';

describe('M7 Prayer Tracker — Windows & Section E Rules (E1, E2, E3, E5)', () => {
  it('builds 5 ordered prayer windows with valid start < end', () => {
    const windows = buildDefaultPrayerWindows('2026-11-24', 'UTC');
    expect(windows).toHaveLength(5);
    expect(windows.map((w) => w.prayer)).toEqual([...PRAYER_ORDER]);

    for (let i = 0; i < windows.length; i++) {
      const start = new Date(windows[i].window_start).getTime();
      const end = new Date(windows[i].window_end).getTime();
      expect(end).toBeGreaterThan(start);
      if (i > 0) {
        expect(start).toBeGreaterThan(new Date(windows[i - 1].window_start).getTime());
      }
    }
  });

  it('classifies all 5 UI states: upcoming, active (due now), done, late, locked', () => {
    const [fajr] = buildDefaultPrayerWindows('2026-11-24', 'UTC');
    expect(
      getPrayerTimingState(
        { status: 'pending', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T04:00:00Z')
      )
    ).toBe('upcoming');
    expect(
      getPrayerTimingState(
        { status: 'pending', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T05:30:00Z')
      )
    ).toBe('active');
    expect(
      getPrayerTimingState(
        { status: 'done', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T05:30:00Z')
      )
    ).toBe('done');
    expect(
      getPrayerTimingState(
        { status: 'done', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T08:00:00Z')
      )
    ).toBe('done');
    expect(
      getPrayerTimingState(
        { status: 'pending', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T08:00:00Z')
      )
    ).toBe('passed');
    expect(
      getPrayerTimingState(
        { status: 'pending', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T04:00:00Z'),
        true
      )
    ).toBe('locked');
    // Due prayer stays active (markable) even while early lock is active
    expect(
      getPrayerTimingState(
        { status: 'pending', window_start: fajr.window_start, window_end: fajr.window_end },
        new Date('2026-11-24T05:30:00Z'),
        true
      )
    ).toBe('active');
  });

  it('E1: 1st early mark fires E1_prayer_early_mark from E_marked_before_its_time', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const nag = controller.recordEarlyPrayerMark({
      prayer: 'isha',
      attempt: 1,
      locked: false,
      now: new Date('2026-11-24T10:00:00Z'),
      screen: 'home',
      state: { trust: 20, level: 1, gender: 'female', nags_enabled: true },
      tasks: [],
    });

    expect(nag?.rule_id).toBe('E1_prayer_early_mark');
    expect(nag?.beats[0]?.text).toBe('That prayer window hasn’t opened yet.');
  });

  it('E2: 2nd early mark fires E2_prayer_repeat_early, 3rd locks the day with E2_prayer_day_locked', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const state = { trust: 20, level: 1, gender: 'female' as const, nags_enabled: true };

    const nag2 = controller.recordEarlyPrayerMark({
      prayer: 'isha',
      attempt: 2,
      locked: false,
      now: new Date('2026-11-24T10:00:05Z'),
      screen: 'home',
      state,
      tasks: [],
    });
    expect(nag2?.rule_id).toBe('E2_prayer_repeat_early');
    expect(nag2?.beats[0]?.text).toBe('Wait for the actual prayer window.');

    const nag3 = controller.recordEarlyPrayerMark({
      prayer: 'isha',
      attempt: 3,
      locked: true,
      now: new Date('2026-11-24T10:00:10Z'),
      screen: 'home',
      state,
      tasks: [],
    });
    expect(nag3?.rule_id).toBe('E2_prayer_day_locked');
    expect(nag3?.beats[0]?.text).toBe('Prayer marking is paused. Check the timer; your other tools are open.');
  });

  it('E3: fires when a prayer window passed unmarked for >= 15 min, not before, and only once per prayer', () => {
    const controller = new XSessionController({ randomFn: () => 0.9 });
    const state = { trust: 20, level: 1, gender: 'male' as const, nags_enabled: true };
    const prayers = [
      {
        id: 'p1',
        prayer: 'fajr' as const,
        occurrence_date: '2026-11-24',
        window_start: '2026-11-24T05:00:00Z',
        window_end: '2026-11-24T12:00:00Z',
        status: 'pending' as const,
      },
    ];

    // 10 min after window end -> should NOT fire yet
    const tooSoon = controller.evaluateDueTasks({
      now: new Date('2026-11-24T12:10:00Z'),
      screen: 'home',
      state,
      tasks: [],
      prayers,
    });
    expect(tooSoon).toBeNull();

    // 16 min after window end -> fires E3 with {prayer} interpolated
    const dueNag = controller.evaluateDueTasks({
      now: new Date('2026-11-24T12:16:00Z'),
      screen: 'home',
      state,
      tasks: [],
      prayers,
    });
    expect(dueNag?.rule_id).toBe('E3_prayer_window_passed');
    expect(dueNag?.beats[0]?.text).toContain('Fajr');

    // Second check later same day -> does NOT re-fire for Fajr
    const duplicate = controller.evaluateDueTasks({
      now: new Date('2026-11-24T12:30:00Z'),
      screen: 'home',
      state,
      tasks: [],
      prayers,
    });
    expect(duplicate).toBeNull();
  });

  it('E5: fires when all 5 prayers are marked within 1 min outside their windows, not when on-time', () => {
    const engine = new RulesEngine({ randomFn: () => 0 });
    const state = { trust: 20, level: 1, gender: 'unset' as const, nags_enabled: true };
    const now = new Date('2026-11-24T22:00:45Z');

    // All 5 marked within 40s, within_window: false -> E5 fires
    const lateEvents = PRAYER_ORDER.map((prayer, i) => ({
      type: 'prayer_marked',
      payload: { prayer, early: false, within_window: false },
      screen: 'home',
      occurred_at: new Date(now.getTime() - (40 - i * 8) * 1000).toISOString(),
    }));

    const nag = engine.evaluate({
      events: lateEvents,
      state,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(nag?.rule_id).toBe('E5_all_five_at_once');
    expect(nag?.beats[0]?.text).toBe('Catching up on earlier prayer marks?');

    // If marked within_window: true -> E5 does NOT fire
    const onTimeEvents = PRAYER_ORDER.map((prayer, i) => ({
      type: 'prayer_marked',
      payload: { prayer, early: false, within_window: true },
      screen: 'home',
      occurred_at: new Date(now.getTime() - (40 - i * 8) * 1000).toISOString(),
    }));
    const onTimeNag = engine.evaluate({
      events: onTimeEvents,
      state,
      now,
      context: { current_screen: 'home', tasks: [], rule_history: [] },
    });
    expect(onTimeNag).toBeNull();
  });
});
