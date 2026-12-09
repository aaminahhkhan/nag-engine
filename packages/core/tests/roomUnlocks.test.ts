import { describe, expect, it } from 'vitest';
import { requirementMet, unlockRoomFeature, ROOM_UNLOCK_EXAMPLES } from '../src/game/roomUnlocks';

const progress = (level: number, trust: number, ...discoveries: string[]) => ({
  level, trust, discoveries: new Set(discoveries),
});

describe('optional room progression', () => {
  it('never locks essential planning or reminders', () => {
    for (const feature of ROOM_UNLOCK_EXAMPLES.filter((f) => f.essential)) {
      expect(unlockRoomFeature(feature, progress(0, 0)).available).toBe(true);
    }
    expect(unlockRoomFeature({
      id: 'critical-reminder', essential: true, requirement: { kind: 'level', minimum: 999 },
    }, progress(0, 0)).reason).toBe('essential');
  });
  it('unlocks optional activities by level', () => {
    const feature = ROOM_UNLOCK_EXAMPLES.find((f) => f.id === 'paper-airplane')!;
    expect(unlockRoomFeature(feature, progress(1, 0)).available).toBe(false);
    expect(unlockRoomFeature(feature, progress(2, 0)).available).toBe(true);
  });
  it('requires both trust and discovery for special letters', () => {
    const feature = ROOM_UNLOCK_EXAMPLES.find((f) => f.id === 'secret-letter')!;
    expect(unlockRoomFeature(feature, progress(9, 3, 'found-hidden-note')).available).toBe(false);
    expect(unlockRoomFeature(feature, progress(9, 4)).available).toBe(false);
    expect(unlockRoomFeature(feature, progress(9, 4, 'found-hidden-note')).available).toBe(true);
  });
  it('supports alternative unlock conditions', () => {
    const requirement = { kind: 'any' as const, requirements: [
      { kind: 'level' as const, minimum: 10 },
      { kind: 'discovery' as const, key: 'hidden-key' },
    ] };
    expect(requirementMet(requirement, progress(1, 0, 'hidden-key'))).toBe(true);
    expect(requirementMet(requirement, progress(1, 0))).toBe(false);
  });
});
