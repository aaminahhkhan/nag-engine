import { describe, expect, it } from 'vitest';
import { airplaneFrame } from '../src/game/paperAirplane';
describe('paper airplane minigame', () => {
 it('starts in the same place and is deterministic', () => {
  const a = { power: 0.8, angleDeg: 35, wind: 0, elapsedMs: 0 };
  expect(airplaneFrame(a)).toEqual(airplaneFrame(a));
  expect(airplaneFrame(a).x).toBe(0.1);
  expect(airplaneFrame(a).finished).toBe(false);
 });
 it('moves in time and eventually finishes', () => {
  const a = { power: 0.8, angleDeg: 35, wind: 0 };
  expect(airplaneFrame({ ...a, elapsedMs: 800 }).x).toBeGreaterThan(0.1);
  const end = airplaneFrame({ ...a, elapsedMs: 2500 });
  expect(end.finished).toBe(true);
  expect(end.score).toBeGreaterThanOrEqual(0);
  expect(end.score).toBeLessThanOrEqual(100);
 });
 it('clamps invalid ranges and rejects NaN', () => {
  const f = airplaneFrame({ power: 999, angleDeg: -999, wind: 999, elapsedMs: 999999 });
  expect(f.x).toBeLessThanOrEqual(0.95);
  expect(f.y).toBeGreaterThanOrEqual(0.08);
  expect(() => airplaneFrame({ power: NaN, angleDeg: 10, wind: 0, elapsedMs: 0 })).toThrow();
 });
});
