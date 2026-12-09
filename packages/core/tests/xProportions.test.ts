import { describe, expect, it } from 'vitest';
import { DEFAULT_X_BODY, frameForX, xRoomToViewport } from '../src/game/xProportions';

describe('X room proportion invariants', () => {
  it('keeps the same width and scale in all animation poses', () => {
    for (const pose of ['sit', 'stand', 'walk', 'turn', 'rise', 'settle'] as const) {
      const f = frameForX(pose, 146);
      expect(f.width).toBe(DEFAULT_X_BODY.width);
      expect(f.scale).toBe(1);
      expect(f.left + f.width / 2).toBe(146);
    }
  });
  it('anchors seated poses to chair and walking poses to floor', () => {
    for (const pose of ['sit', 'settle'] as const) {
      expect(frameForX(pose, 146).footY).toBe(DEFAULT_X_BODY.chairSeatY);
    }
    for (const pose of ['stand', 'walk', 'turn', 'rise'] as const) {
      expect(frameForX(pose, 146).footY).toBe(DEFAULT_X_BODY.floorY);
    }
  });
  it('applies viewport scale uniformly rather than stretching X', () => {
    const f = frameForX('walk', 146);
    const scaled = xRoomToViewport(f, 0.75);
    expect(scaled.width / scaled.height).toBeCloseTo(f.width / f.height);
    expect(scaled.footY).toBe(f.footY * 0.75);
  });
  it('rejects invalid geometry', () => {
    expect(() => frameForX('stand', Number.NaN)).toThrow();
    expect(() => xRoomToViewport(frameForX('stand', 146), 0)).toThrow();
  });
});
