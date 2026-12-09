import { describe, expect, it } from 'vitest';
import { movementFrame, transitionFrame } from '../src/game/xMotion';
import { frameForX } from '../src/game/xProportions';

describe('X movement in a shared room coordinate system', () => {
  it('moves linearly without changing X width, height or foot level', () => {
    const start = movementFrame({fromX: 20,toX: 180,durationMs: 1000,elapsedMs: 0,pose:'walk'});
    const half = movementFrame({fromX: 20,toX: 180,durationMs: 1000,elapsedMs: 500,pose:'walk'});
    const end = movementFrame({fromX: 20,toX: 180,durationMs: 1000,elapsedMs: 1000,pose:'walk'});
    expect(half.left + half.width / 2).toBe(100);
    expect([start.width, half.width, end.width]).toEqual([48,48,48]);
    expect([start.height,half.height,end.height]).toEqual([112,112,112]);
    expect(start.footY).toBe(half.footY);
    expect(half.footY).toBe(end.footY);
    expect(end.pose).toBe('stand');
  });
  it('clamps time and refuses invalid durations', () => {
    expect(movementFrame({fromX: 0,toX: 100,durationMs: 100,elapsedMs: 200,pose:'walk'}).left).toBe(frameForX('stand',100).left);
    expect(() => movementFrame({fromX: 0,toX: 100,durationMs: 0,elapsedMs: 1,pose:'walk'})).toThrow();
  });
  it('transitions between seated and standing geometry without width distortion', () => {
    const sit = frameForX('sit', 146);
    const stand = frameForX('stand',146);
    const start = transitionFrame('sit-to-stand',0,146);
    const middle = transitionFrame('sit-to-stand',0.5,146);
    const end = transitionFrame('sit-to-stand',1,146);
    expect(start.top).toBe(sit.top);
    expect(end.top).toBe(stand.top);
    expect(middle.width).toBe(sit.width);
    expect(middle.height).toBe((sit.height+stand.height)/2);
    expect(middle.scale).toBe(1);
    expect(transitionFrame('stand-to-sit',1,146).top).toBe(sit.top);
  });
});
