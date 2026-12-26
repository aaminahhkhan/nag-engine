import { describe, expect, it } from 'vitest';
import {
  buildRuleHistoryFromEvents,
  getMissingLinePoolsReport,
  RulesEngine,
  XSessionController,
} from '../src';

describe('M8a Persistence from nag_shown, Streaks (H2/H3/H4) & Rare Praise (I2)', () => {
  it('rebuilds rule_history from nag_shown events across reloads (preserving cooldowns, caps, and line_id suppression)', () => {
    const t0 = new Date('2026-11-24T10:00:00Z');
    const persistedEvents = [
      {
        type: 'nag_shown',
        payload: {
          rule_id: 'H2_return_after_absence',
          line_id: 'H_back_after_days_away:0',
          line_text: '...you’re back.',
        },
        screen: 'home',
        occurred_at: t0.toISOString(),
      },
    ];

    const history = buildRuleHistoryFromEvents(persistedEvents);
    expect(history).toHaveLength(1);
    expect(history[0].rule_id).toBe('H2_return_after_absence');
    expect(history[0].line_id).toBe('H_back_after_days_away:0');

    // Simulate reload: fresh controller hydrated ONLY from events
    const reloaded = new XSessionController({ randomFn: () => 0 });
    reloaded.hydrateFromServer({ events: persistedEvents, now: t0 });

    // Cooldown & daily cap block H2 from firing again 10 minutes later on the same day
    const nag = reloaded.recordAppOpened({
      daysAway: 4,
      now: new Date('2026-11-24T10:10:00Z'),
      screen: 'home',
      state: { trust: 20, level: 1, gender: 'female', nags_enabled: true },
      tasks: [],
    });
    expect(nag).toBeNull();
  });

  it('H2: fires H_back_after_days_away when user returns after 3+ days away', () => {
    const controller = new XSessionController({ randomFn: () => 0.99 });
    const nag = controller.recordAppOpened({
      daysAway: 4,
      now: new Date('2026-11-24T09:00:00Z'),
      screen: 'home',
      state: { trust: 20, level: 1, gender: 'female', nags_enabled: true },
      tasks: [],
    });

    expect(nag?.rule_id).toBe('H2_return_after_absence');
    expect(nag?.line_id).toBe('H_back_after_days_away:2');
    expect(nag?.beats[0].text).toBe('4 days. noted.');
  });

  it('H3: fires H_streak_milestone at 7, 14, and 30 days (and splits beat 2 line cleanly)', () => {
    const controller = new XSessionController({ randomFn: () => 0.3 }); // first wary-tier milestone has authored second beat
    const nag7 = controller.recordDayClosed({
      date: '2026-11-23',
      goodDay: true,
      streakBefore: 6,
      streakCurrent: 7,
      now: new Date('2026-11-24T08:00:00Z'),
      screen: 'home',
      state: { trust: 25, level: 2, gender: 'female', nags_enabled: true },
      tasks: [],
    });

    expect(nag7?.rule_id).toBe('H3_streak_milestone');
    expect(nag7?.beats).toHaveLength(2);
    expect(nag7?.beats[0].text).toBe('7 days of showing up.');
    expect(nag7?.beats[1].text).toBe('That’s worth noticing.');
    expect(nag7?.line_id).toBe('H_streak_milestone_wary:0');

    // Non-milestone day (e.g. 8) does not fire H3
    const nag8 = controller.recordDayClosed({
      date: '2026-11-24',
      goodDay: true,
      streakBefore: 7,
      streakCurrent: 8,
      now: new Date('2026-11-25T08:00:00Z'),
      screen: 'home',
      state: { trust: 26, level: 2, gender: 'female', nags_enabled: true },
      tasks: [],
    });
    expect(nag8).toBeNull();
  });

  it('H4: fires H_streak_broken when a non-zero streak resets to 0', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const nag = controller.recordDayClosed({
      date: '2026-11-23',
      goodDay: false,
      streakBefore: 5,
      streakCurrent: 0,
      now: new Date('2026-11-24T08:00:00Z'),
      screen: 'home',
      state: { trust: 19, level: 2, gender: 'male', nags_enabled: true },
      tasks: [],
    });

    expect(nag?.rule_id).toBe('H4_streak_broken');
    expect(nag?.beats[0].text).toBe('Ah, the streak ended. Past work is still there.');
  });

  it('I2: rare praise fires when all tasks done, trust >= 25, no suspicion flags, <= once per 4 days, 15% chance or guaranteed at milestone', () => {
    const now = new Date('2026-11-24T18:00:05Z');
    const doneTasks = [
      { id: 't1', title: 'Study', status: 'done' as const },
      { id: 't2', title: 'Read', status: 'done' as const },
    ];
    const completionEvent = {
      type: 'task_completed',
      payload: { task_id: 't2' },
      screen: 'home',
      occurred_at: '2026-11-24T18:00:01Z',
    };

    // 1. Trust < 25 (sus tier) -> never fires even on low roll
    const engineLowRoll = new RulesEngine({ randomFn: () => 0.05 });
    expect(
      engineLowRoll.evaluate({
        events: [completionEvent],
        state: { trust: 20, level: 2, streak_current: 3, nags_enabled: true },
        now,
        context: { current_screen: 'home', tasks: doneTasks, rule_history: [] },
      })
    ).toBeNull();

    // 2. Trust >= 25 (wary) + roll 0.05 (< 0.15) + clean day -> fires I2!
    const praise = engineLowRoll.evaluate({
      events: [completionEvent],
      state: { trust: 28, level: 2, streak_current: 3, nags_enabled: true },
      now,
      context: { current_screen: 'home', tasks: doneTasks, rule_history: [] },
    });
    expect(praise?.rule_id).toBe('I2_rare_praise');
    expect(praise?.beats[0].text).toBe('All the recorded tasks are done. Good work.');
    expect(praise?.line_id).toBe('I2_wary:0');

    // 3. Roll 0.50 (>= 0.15) on non-milestone day -> does not fire
    const engineHighRoll = new RulesEngine({ randomFn: () => 0.5 });
    expect(
      engineHighRoll.evaluate({
        events: [completionEvent],
        state: { trust: 28, level: 2, streak_current: 3, nags_enabled: true },
        now,
        context: { current_screen: 'home', tasks: doneTasks, rule_history: [] },
      })
    ).toBeNull();

    // 4. Roll 0.50 on 7-day streak milestone -> GUARANTEED to fire!
    const guaranteed = engineHighRoll.evaluate({
      events: [completionEvent],
      state: { trust: 28, level: 2, streak_current: 7, nags_enabled: true },
      now,
      context: { current_screen: 'home', tasks: doneTasks, rule_history: [] },
    });
    expect(guaranteed?.rule_id).toBe('I2_rare_praise');

    // 5. Suspicion flag today (e.g. early prayer mark) blocks I2 even on milestone
    expect(
      engineLowRoll.evaluate({
        events: [
          completionEvent,
          {
            type: 'prayer_marked',
            payload: { prayer: 'isha', early: true },
            screen: 'home',
            occurred_at: '2026-11-24T12:00:00Z',
          },
        ],
        state: { trust: 35, level: 4, streak_current: 7, nags_enabled: true },
        now,
        context: { current_screen: 'home', tasks: doneTasks, rule_history: [] },
      })
    ).toBeNull();
  });

  it('reports actual authored trust-tier pool coverage without claiming missing rules are implemented', () => {
    const report = getMissingLinePoolsReport();
    expect(report.missingTrustTierPools).toEqual([]);
    expect(report.missingCatalogSusPools.length).toBeGreaterThan(0);
  });
});
