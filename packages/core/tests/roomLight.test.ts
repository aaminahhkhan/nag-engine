import { describe, expect, it } from 'vitest';
import { canUseStudyLamp, readStudyLamp, studyLampStorageKey } from '../src/game/roomLight';

describe('study lamp', () => {
  it('uses existing room access, ownership, and equipment', () => {
    const room = { room_open: true, owned: ['lamp'], equipped: 'lamp' };
    expect(canUseStudyLamp(room)).toBe(true);
    expect(canUseStudyLamp({ ...room, equipped: null })).toBe(false);
    expect(canUseStudyLamp({ ...room, owned: [] })).toBe(false);
    expect(canUseStudyLamp({ ...room, room_open: false })).toBe(false);
    expect(canUseStudyLamp(null)).toBe(false);
  });
  it('starts unlit and accepts only the explicitly saved setting', () => {
    expect(readStudyLamp(null)).toBe(false);
    expect(readStudyLamp('unlit')).toBe(false);
    expect(readStudyLamp('corrupt')).toBe(false);
    expect(readStudyLamp('lit')).toBe(true);
  });
  it('separates accounts and refuses blank accounts', () => {
    expect(studyLampStorageKey('fictional-a')).not.toBe(studyLampStorageKey('fictional-b'));
    expect(studyLampStorageKey(' ')).toBeNull();
  });
});
