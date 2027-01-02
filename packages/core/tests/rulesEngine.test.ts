import { describe, expect, it } from 'vitest';
import {
  Event,
  getTeaseTier,
  getTrustTier,
  interpolateText,
  RulesEngine,
  UserState
} from '../src/index';

describe('RulesEngine', () => {
  const baseState: UserState = {
    trust: 20, // sus tier
    level: 1,
    gender: 'female',
    intensity: 2,
    nags_enabled: true
  };

  const createEngine = (options?: any) => {
    return new RulesEngine({
      randomFn: () => 0, // deterministic: picks first available line
      ...options
    });
  };

  it('uses the saved intensity for a poke without changing the reaction rule', () => {
    const now = new Date('2026-11-23T10:00:01Z');
    const events: Event[] = [{ type: 'x_poked', occurred_at: '2026-11-23T10:00:00Z' }];
    const results = [1, 2, 3].map(intensity => createEngine().evaluate({
      events, now, state: { ...baseState, intensity },
    }));
    expect(results.map(result => result?.rule_id)).toEqual(Array(3).fill('A1_poke_flat'));
    const lines = results.map(result => result?.beats[0]?.text);
    expect(lines.every(Boolean)).toBe(true);
    expect(new Set(lines).size).toBe(3);
  });

  describe('Tiers & Helpers', () => {
    it('calculates trust tier correctly from trust values', () => {
      expect(getTrustTier(0)).toBe('sus');
      expect(getTrustTier(24)).toBe('sus');
      expect(getTrustTier(25)).toBe('wary');
      expect(getTrustTier(49)).toBe('wary');
      expect(getTrustTier(50)).toBe('grudging');
      expect(getTrustTier(74)).toBe('grudging');
      expect(getTrustTier(75)).toBe('reluctant');
      expect(getTrustTier(100)).toBe('reluctant');
    });

    it('interpolates placeholders with gender title and task name', () => {
      expect(
        interpolateText('{title}, i’m not a button.', { title: 'Miss' })
      ).toBe('Miss, i’m not a button.');

      expect(
        interpolateText('{title}, i’m not a button.', { title: '' })
      ).toBe('i’m not a button.');

      expect(
        interpolateText('have you done {task} now?', { task: 'Morning Workout' })
      ).toBe('have you done Morning Workout now?');

      expect(
        interpolateText('{n} tasks. not done. i counted.', { n: 4 })
      ).toBe('4 tasks. not done. i counted.');
    });
  });

  it('changes the wording, but not the rule or delivery, across all three intensities', () => {
    const now = new Date('2026-11-23T10:00:00Z');
    const events: Event[] = [{ type: 'x_poked', occurred_at: now.toISOString() }];
    const results = [1, 2, 3].map(intensity => createEngine().evaluate({events,state:{...baseState,intensity},now}));
    expect(results.map(nag=>nag?.rule_id)).toEqual(Array(3).fill('A1_poke_flat'));
    expect(results.map(nag=>nag?.delivery)).toEqual(Array(3).fill('bubble'));
    expect(new Set(results.map(nag=>nag?.beats[0]?.text)).size).toBe(3);
    expect(createEngine().evaluate({events,state:{...baseState,intensity:3,nags_enabled:false},now})).toBeNull();
  });

  describe('Poking escalation (A1 & G18)', () => {
    const engine = createEngine();

    it('reacts to 1-2 pokes with flat tier', () => {
      const now = new Date('2026-11-23T10:00:00Z');
      const events: Event[] = [
        { type: 'x_poked', occurred_at: '2026-11-23T10:00:00Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('A1_poke_flat');
      expect(nag?.delivery).toBe('bubble');
      expect(nag?.beats[0].text).toBe('Mm? Use your words.'); // first line in A1_taps_1_2
    });

    it('reacts to 3-5 pokes with irritated tier', () => {
      const now = new Date('2026-11-23T10:00:05Z');
      const events: Event[] = [
        { type: 'x_poked', occurred_at: '2026-11-23T10:00:00Z' },
        { type: 'x_poked', occurred_at: '2026-11-23T10:00:02Z' },
        { type: 'x_poked', occurred_at: '2026-11-23T10:00:05Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('A1_poke_irritated');
      expect(nag?.beats[0].text).toBe('You doing this on purpose now?');
    });

    it('reacts to 6-9 pokes with annoyed tier', () => {
      const now = new Date('2026-11-23T10:00:15Z');
      const events: Event[] = [];
      for (let i = 0; i < 7; i++) {
        events.push({
          type: 'x_poked',
          occurred_at: new Date(now.getTime() - (7 - i) * 1000).toISOString()
        });
      }

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('A1_poke_annoyed');
      expect(nag?.beats[0].text).toBe('Hey. Not joking now. Give me a sec.');
    });

    it('reacts to 10+ pokes with angry tier', () => {
      const now = new Date('2026-11-23T10:00:20Z');
      const events: Event[] = [];
      for (let i = 0; i < 11; i++) {
        events.push({
          type: 'x_poked',
          occurred_at: new Date(now.getTime() - (11 - i) * 1000).toISOString()
        });
      }

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('A1_poke_angry');
      expect(nag?.beats[0].text).toBe('STOP.');
    });

    it('resets poke counter after 2 minutes of silence', () => {
      const now = new Date('2026-11-23T10:03:00Z');
      const events: Event[] = [
        // 5 pokes 3 minutes ago
        { type: 'x_poked', occurred_at: '2026-11-23T09:59:00Z' },
        { type: 'x_poked', occurred_at: '2026-11-23T09:59:05Z' },
        { type: 'x_poked', occurred_at: '2026-11-23T09:59:10Z' },
        // New single poke right now
        { type: 'x_poked', occurred_at: '2026-11-23T10:03:00Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      // Should reset to flat because > 120s passed since previous pokes
      expect(nag?.rule_id).toBe('A1_poke_flat');
    });
  });

  describe('Toggle loop (D1)', () => {
    const engine = createEngine();

    it('does not fire for fewer than 3 flips', () => {
      const now = new Date('2026-11-23T10:00:20Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:05Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:15Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).toBeNull();
    });

    it('fires tier 1 for a 3-flip toggle loop', () => {
      const now = new Date('2026-11-23T10:00:30Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:05Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:15Z' },
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:25Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('D1_toggle_loop_tier1');
      expect(nag?.beats[0].text).toBe('make up your mind.');
    });

    it('fires tier 2 for a 5-flip toggle loop', () => {
      const now = new Date('2026-11-23T10:00:50Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:05Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:15Z' },
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:25Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:35Z' },
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:45Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('D1_toggle_loop_tier2');
      expect(nag?.beats[0].text).toBe('again? pick a lane.');
    });

    it('fires lock for a 6-flip toggle loop', () => {
      const now = new Date('2026-11-23T10:00:55Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:05Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:15Z' },
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:25Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:35Z' },
        { type: 'task_completed', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:45Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-1', title: 'Reading' }, occurred_at: '2026-11-23T10:00:50Z' }
      ];

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('D1_toggle_loop_lock');
      expect(nag?.beats[0].text).toBe('Okay. Two-minute pause on Reading.');
    });
  });

  describe('Task due (B1)', () => {
    const engine = createEngine();
    const taskContext = [
      {
        id: 'task-gym',
        title: 'gym',
        scheduled_at: '2026-11-23T10:00:00Z',
        duration_min: 30,
        status: 'pending' as const
      }
    ];

    it('does not fire before scheduled time', () => {
      const now = new Date('2026-11-23T09:59:00Z');
      const nag = engine.evaluate({
        events: [],
        state: baseState,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).toBeNull();
    });

    it('fires single beat at scheduled time when unmarked', () => {
      const now = new Date('2026-11-23T10:01:00Z'); // 1 min past
      const nag = engine.evaluate({
        events: [],
        state: baseState,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('B1_task_due_at_time');
      expect(nag?.delivery).toBe('notification');
      expect(nag?.beats.length).toBe(1);
      expect(nag?.beats[0].text).toBe('Hey, gym was for now. Where are we starting?');
      const mild = engine.evaluate({events:[],state:{...baseState,intensity:1},now,context:{tasks:taskContext}});
      const strict = engine.evaluate({events:[],state:{...baseState,intensity:3},now,context:{tasks:taskContext}});
      expect(mild?.beats[0].text).toBe('gym is up. Want to start with one small bit?');
      expect(strict?.beats[0].text).toBe('Time for gym. Pick the first step and do it.');
      expect(mild?.rule_id).toBe(strict?.rule_id);
      expect(mild?.beats[0].delay_ms).toBe(strict?.beats[0].delay_ms);
    });

    it('does not fire at all if task is marked completed', () => {
      const now = new Date('2026-11-23T10:01:00Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-gym' }, occurred_at: '2026-11-23T10:00:30Z' }
      ];
      const nag = engine.evaluate({
        events,
        state: baseState,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).toBeNull();
    });

    it('offers one neutral check-in after the scheduled end plus grace', () => {
      const now = new Date('2026-11-23T10:36:00Z'); // 6 min past planned end
      const nag = engine.evaluate({
        events: [],
        state: baseState,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('B1_task_due_unmarked');
      expect(nag?.beats.length).toBe(1);
      expect(nag?.beats[0].text).toBe('So… gym. Done, halfway, or did life happen?');
      expect(nag?.beats[0].delay_ms).toBe(0);
      expect(nag?.beats.some((b) => b.text === 'Hey, gym was for now. Where are we starting?')).toBe(false);
    });

    it('stays quiet mid-task, ignores stale follow-ups and does not guess a duration', () => {
      for (const [time, duration_min] of [['10:06', 30], ['10:40', 30], ['10:36', null]] as const) {
        expect(engine.evaluate({
          now: new Date(`2026-11-23T${time}:00Z`), events: [], state: baseState,
          context: { tasks: [{ ...taskContext[0], duration_min }] },
        })).toBeNull();
      }
    });

    it('fires task_due after a task is completed and then undone', () => {
      const now = new Date('2026-11-23T10:36:00Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-gym' }, occurred_at: '2026-11-23T10:00:30Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-gym' }, occurred_at: '2026-11-23T10:01:00Z' }
      ];
      const nag = engine.evaluate({
        events,
        state: baseState,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).not.toBeNull();
      expect(nag?.rule_id).toBe('B1_task_due_unmarked');
    });

    it('does not fire task_due after complete -> undo -> complete', () => {
      const now = new Date('2026-11-23T10:36:00Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 'task-gym' }, occurred_at: '2026-11-23T10:00:30Z' },
        { type: 'task_uncompleted', payload: { task_id: 'task-gym' }, occurred_at: '2026-11-23T10:01:00Z' },
        { type: 'task_completed', payload: { task_id: 'task-gym' }, occurred_at: '2026-11-23T10:02:00Z' }
      ];
      const nag = engine.evaluate({
        events,
        state: baseState,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).toBeNull();
    });
  });

  describe('Cooldown and Daily Cap behavior', () => {
    const engine = createEngine();

    it('respects rule cooldown period', () => {
      const now1 = new Date('2026-11-23T10:00:30Z');
      const events: Event[] = [
        { type: 'task_completed', payload: { task_id: 't-1' }, occurred_at: '2026-11-23T10:00:10Z' },
        { type: 'task_uncompleted', payload: { task_id: 't-1' }, occurred_at: '2026-11-23T10:00:20Z' },
        { type: 'task_completed', payload: { task_id: 't-1' }, occurred_at: '2026-11-23T10:00:30Z' }
      ];

      // First evaluation fires
      const nag1 = engine.evaluate({ events, state: baseState, now: now1 });
      expect(nag1?.rule_id).toBe('D1_toggle_loop_tier1');

      // Second evaluation 10 seconds later: blocked by 30s cooldown
      const now2 = new Date('2026-11-23T10:00:40Z');
      const nag2 = engine.evaluate({
        events,
        state: baseState,
        now: now2,
        context: {
          rule_history: [
            { rule_id: 'D1_toggle_loop_tier1', fired_at: now1 }
          ]
        }
      });
      expect(nag2).toBeNull();

      // Third evaluation 35 seconds later: cooldown expired, new toggle triggers it again
      const now3 = new Date('2026-11-23T10:01:05Z');
      const events3: Event[] = [
        { type: 'task_completed', payload: { task_id: 't-1' }, occurred_at: '2026-11-23T10:00:50Z' },
        { type: 'task_uncompleted', payload: { task_id: 't-1' }, occurred_at: '2026-11-23T10:01:00Z' },
        { type: 'task_completed', payload: { task_id: 't-1' }, occurred_at: '2026-11-23T10:01:05Z' }
      ];
      const nag3 = engine.evaluate({
        events: events3,
        state: baseState,
        now: now3,
        context: {
          rule_history: [
            { rule_id: 'D1_toggle_loop_tier1', fired_at: now1 }
          ]
        }
      });
      expect(nag3?.rule_id).toBe('D1_toggle_loop_tier1');
    });

    it('respects daily cap on task due nags', () => {
      const now = new Date('2026-11-23T15:00:00Z');
      const taskContext = [
        { id: 'task-1', title: 'study', scheduled_at: '2026-11-23T14:50:00Z', status: 'pending' as const }
      ];

      // 4 previous firings today (daily cap is 4)
      const ruleHistory = [
        { rule_id: 'B1_task_due_unmarked', fired_at: new Date('2026-11-23T08:00:00Z') },
        { rule_id: 'B1_task_due_unmarked', fired_at: new Date('2026-11-23T09:00:00Z') },
        { rule_id: 'B1_task_due_unmarked', fired_at: new Date('2026-11-23T11:00:00Z') },
        { rule_id: 'B1_task_due_unmarked', fired_at: new Date('2026-11-23T13:00:00Z') }
      ];

      const nag = engine.evaluate({
        events: [],
        state: baseState,
        now,
        context: { tasks: taskContext, rule_history: ruleHistory }
      });
      expect(nag).toBeNull(); // Capped
    });
  });

  describe('Teasing Fatigue Tiers', () => {
    const engine = createEngine();

    it('calculates fatigue tiers and uses fatigue pools', () => {
      const now = new Date('2026-11-23T10:00:00Z');
      const events: Event[] = [];

      // Generate 3 teasing days in the last 14 days (10+ pokes each day)
      for (let day = 1; day <= 3; day++) {
        const dayDate = new Date(now.getTime() - day * 86400000);
        for (let p = 0; p < 11; p++) {
          events.push({
            type: 'x_poked',
            occurred_at: new Date(dayDate.getTime() + p * 1000).toISOString()
          });
        }
      }

      // Add a poke right now
      events.push({ type: 'x_poked', occurred_at: now.toISOString() });

      // Tease tier should be 'tired' (2 to 4 teasing days)
      expect(getTeaseTier(events, now)).toBe('tired');

      const nag = engine.evaluate({ events, state: baseState, now });
      expect(nag).not.toBeNull();
      // Should pick from fatigue_tired_poke
      expect(nag?.beats[0].text).toBe('again.');
    });

    it('recovers one tier after 3 clean days in a row', () => {
      const now = new Date('2026-11-23T10:00:00Z');
      const events: Event[] = [];

      // 3 teasing days occurring 6, 7, 8 days ago
      for (let day = 6; day <= 8; day++) {
        const dayDate = new Date(now.getTime() - day * 86400000);
        for (let p = 0; p < 11; p++) {
          events.push({
            type: 'x_poked',
            occurred_at: new Date(dayDate.getTime() + p * 1000).toISOString()
          });
        }
      }

      // Days 1, 2, 3 before now are clean (0 teasing)
      // Base tier would be 'tired' (3 teasing days), but 3 clean days recovers to 'fresh'
      expect(getTeaseTier(events, now)).toBe('fresh');
    });
  });

  describe('Repetition suppression (G7)', () => {
    it('does not repeat the same line within repetition_suppression_days', () => {
      const now = new Date('2026-11-23T10:00:00Z');
      const events: Event[] = [
        { type: 'x_poked', occurred_at: now.toISOString() }
      ];

      // Engine with randomFn picking index 0
      const engine = createEngine();

      // First time: picks 'Mm? Use your words.'
      const nag1 = engine.evaluate({ events, state: baseState, now });
      expect(nag1?.beats[0].text).toBe('Mm? Use your words.');

      // Second time: 'Mm? Use your words.' was used 1 hour ago
      const nag2 = engine.evaluate({
        events,
        state: baseState,
        now,
        context: {
          rule_history: [
            { rule_id: 'A1_poke_flat', fired_at: new Date(now.getTime() - 3600000), line: 'Mm? Use your words.' }
          ]
        }
      });

      // Second time picks the next available line ('Oh, hi. Is this a hello or a problem?')
      expect(nag2?.beats[0].text).toBe('Oh, hi. Is this a hello or a problem?');
    });
  });

  describe('Global Controls (G8, G10, G19)', () => {
    const engine = createEngine();

    it('silences all nags when nags_enabled is false', () => {
      const now = new Date('2026-11-23T10:00:00Z');
      const events: Event[] = [
        { type: 'x_poked', occurred_at: now.toISOString() }
      ];

      const nag = engine.evaluate({
        events,
        state: { ...baseState, nags_enabled: false },
        now
      });
      expect(nag).toBeNull();
    });

    it('silences all nags on Help screen', () => {
      const now = new Date('2026-11-23T10:00:00Z');
      const events: Event[] = [
        { type: 'x_poked', occurred_at: now.toISOString() }
      ];

      const nag = engine.evaluate({
        events,
        state: baseState,
        now,
        context: { current_screen: 'help' }
      });
      expect(nag).toBeNull();
    });

    it('suppresses scheduled task notifications during quiet hours', () => {
      const now = new Date('2026-11-23T23:30:00Z'); // 23:30 (quiet hours 22:00 to 07:00)
      const taskContext = [
        { id: 'task-1', title: 'reading', scheduled_at: '2026-11-23T23:25:00Z', status: 'pending' as const }
      ];

      const stateWithQuiet: UserState = {
        ...baseState,
        quiet_hours: { start: '22:00', end: '07:00' }
      };

      const nag = engine.evaluate({
        events: [],
        state: stateWithQuiet,
        now,
        context: { tasks: taskContext }
      });
      expect(nag).toBeNull();
    });
  });
});
