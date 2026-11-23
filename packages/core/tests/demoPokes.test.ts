import { describe, it } from 'vitest';
import linesData from '../src/content/lines.sus.json';
import { RulesEngine } from '../src/rules/engine';

describe('Sample Poke Sequence Demonstration', () => {
  it('demonstrates escalating poke reactions in terminal', () => {
    const engine = new RulesEngine({
      linePools: (linesData as any).pools
    });

    const userState = {
      trust: 20, // sus tier
      level: 1,
      gender: 'female' as const,
      intensity: 2,
      nags_enabled: true
    };

    console.log('\n' + '='.repeat(70));
    console.log('LifeQuest Rules Engine: Sample Poke Sequence Demonstration');
    console.log('UserState: Trust=20 (sus), Gender=female (title=Miss)');
    console.log('='.repeat(70));

    const startTime = new Date('2026-11-23T12:00:00Z');
    const events: any[] = [];

    const tapOffsets = [
      { sec: 0, label: 'Tap #1 (single tap)' },
      { sec: 3, label: 'Tap #2 (rapid follow-up)' },
      { sec: 6, label: 'Tap #3 (3 taps in 6s -> irritated threshold)' },
      { sec: 9, label: 'Tap #4 (continued poking)' },
      { sec: 12, label: 'Tap #5 (continued poking)' },
      { sec: 15, label: 'Tap #6 (6 taps -> annoyed threshold)' },
      { sec: 18, label: 'Tap #7 (annoyed)' },
      { sec: 21, label: 'Tap #8 (annoyed)' },
      { sec: 24, label: 'Tap #9 (last warning)' },
      { sec: 27, label: 'Tap #10 (10 taps -> angry escalation!)' },
      { sec: 160, label: 'Tap #11 (after 133s silence -> counter reset to flat)' }
    ];

    for (const tap of tapOffsets) {
      const tapTime = new Date(startTime.getTime() + tap.sec * 1000);
      events.push({
        type: 'x_poked',
        occurred_at: tapTime.toISOString()
      });

      const nag = engine.evaluate({
        events,
        state: userState,
        now: tapTime
      });

      const timeStr = `+${tap.sec}s`.padStart(6);
      const ruleId = nag?.rule_id || 'no_reaction';
      const text = nag?.beats?.map((b) => `"${b.text}"`).join(' | ') || 'none';

      console.log(`[${timeStr}] ${tap.label.padEnd(50)} -> [${ruleId}] ${text}`);
    }

    console.log('='.repeat(70));
    console.log('Demonstration: Teasing Fatigue Tier (Tired)');
    console.log('Generating 3 teasing days in the last 14 days...');
    console.log('='.repeat(70));

    const fatigueEvents: any[] = [];
    for (let day = 1; day <= 3; day++) {
      const dayDate = new Date(startTime.getTime() - day * 86400000);
      for (let p = 0; p < 11; p++) {
        fatigueEvents.push({
          type: 'x_poked',
          occurred_at: new Date(dayDate.getTime() + p * 1000).toISOString()
        });
      }
    }

    const pokeToday = new Date(startTime.getTime());
    fatigueEvents.push({
      type: 'x_poked',
      occurred_at: pokeToday.toISOString()
    });

    const fatigueNag = engine.evaluate({
      events: fatigueEvents,
      state: userState,
      now: pokeToday
    });

    console.log(`Tease tier: tired`);
    console.log(`Rule fired: [${fatigueNag?.rule_id}]`);
    console.log(`X says:     "${fatigueNag?.beats[0].text}"`);
    console.log('='.repeat(70) + '\n');
  });
});
