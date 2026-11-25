import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIVE_CONFIG,
  formatScenarioResultsMarkdown,
  getScenarioCountByMilestone,
  MANUAL_SCENARIOS,
  parseLiveConfig,
} from '../src';

describe('T3 Manual Scenario Catalog & Results Exporter', () => {
  it('computes scenario expected results dynamically from live config values', () => {
    const customCfg = parseLiveConfig([
      { key: 'xp_per_effort', value: 20 },
      { key: 'important_multiplier', value: 2 },
      { key: 'coins_divisor', value: 4 },
      { key: 'prayer_xp', value: 14 },
      { key: 'cooldown_escalation_seconds_1', value: 45 },
    ]);

    const m2Normal = MANUAL_SCENARIOS.find((s) => s.id === 'T-M2-01')!;
    expect(m2Normal.expected(customCfg)).toContain('+40 XP');
    expect(m2Normal.expected(customCfg)).toContain('+10 Coins');

    const prayerLate = MANUAL_SCENARIOS.find((s) => s.id === 'T-PRAYER-02')!;
    expect(prayerLate.expected(customCfg)).toContain('+7 XP');

    const cooldown = MANUAL_SCENARIOS.find((s) => s.id === 'T-M8B-01')!;
    expect(cooldown.expected(customCfg)).toContain('45s');
  });

  it('covers every built milestone (M2 through M9) with at least 2 scenarios each', () => {
    const counts = getScenarioCountByMilestone();
    expect(counts['M2']).toBeGreaterThanOrEqual(2);
    expect(counts['M3']).toBeGreaterThanOrEqual(2);
    expect(counts['M4-M5']).toBeGreaterThanOrEqual(2);
    expect(counts['M7']).toBeGreaterThanOrEqual(2);
    expect(counts['M8a']).toBeGreaterThanOrEqual(2);
    expect(counts['M8b']).toBeGreaterThanOrEqual(2);
    expect(counts['M9']).toBeGreaterThanOrEqual(2);
    expect(counts['M6 (Phone-Only)']).toBeGreaterThanOrEqual(2);
  });

  it('exports markdown with failed scenarios listed FIRST including ID, what I did, and what I saw', () => {
    const md = formatScenarioResultsMarkdown(
      MANUAL_SCENARIOS.slice(0, 3),
      {
        'T-M2-01': { status: 'pass' },
        'T-M2-02': {
          status: 'fail',
          whatIDid: 'Completed effort-4 important task at 40 XP',
          whatISaw: 'Level stayed at Lv.1 instead of Lv.2',
        },
      },
      DEFAULT_LIVE_CONFIG
    );

    const failIdx = md.indexOf('## Failed (1)');
    const passIdx = md.indexOf('## Passed (1)');
    const untestedIdx = md.indexOf('## Untested (1)');
    expect(failIdx).toBeGreaterThan(-1);
    expect(passIdx).toBeGreaterThan(failIdx);
    expect(untestedIdx).toBeGreaterThan(passIdx);
    expect(md).toContain('`T-M2-02`');
    expect(md).toContain('Completed effort-4 important task at 40 XP');
    expect(md).toContain('Level stayed at Lv.1 instead of Lv.2');
  });
});
