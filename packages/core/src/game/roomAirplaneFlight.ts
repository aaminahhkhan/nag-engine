/**
 * Physical movement of a folded paper airplane in X's actual room.
 * Coordinates are normalized to the backdrop (0 = left/top, 1 = right/bottom).
 * The final point is the visible floor, not a score-card result.
 */
export type RoomAirplanePose = Readonly<{
  x: number;
  y: number;
  rotationDeg: number;
  landed: boolean;
}>;
export type RoomAirplaneThrow = Readonly<{
  elapsedMs: number;
  power: number;
  angleDeg: number;
  wind?: number;
}>;
export const ROOM_AIRPLANE_DURATION_MS = 2300;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function roomAirplanePose(input: RoomAirplaneThrow): RoomAirplanePose {
  const { elapsedMs, power, angleDeg, wind = 0 } = input;
  if (![elapsedMs, power, angleDeg, wind].every(Number.isFinite)) {
    throw new Error('Room airplane inputs must be finite');
  }
  const progress = clamp(elapsedMs / ROOM_AIRPLANE_DURATION_MS, 0, 1);
  const strength = clamp(power, 0.4, 1);
  const angle = clamp(angleDeg, 15, 75);
  const breeze = clamp(wind, -1, 1);
  const rise = 0.12 + (angle / 75) * 0.10;
  const horizontal = 0.39 + strength * 0.15 + breeze * 0.035;
  // A smooth arc: launch at desk height, climb across the room, descend
  // onto the floor at y=.75.  The settled endpoint is kept on the floor.
  const x = clamp(0.25 + horizontal * progress, 0.1, 0.94);
  const y = 0.51 - rise * Math.sin(Math.PI * progress) + 0.24 * progress * progress;
  const rotationDeg = -(angle * 0.56) * (1 - progress) + 52 * progress * progress;
  return { x, y, rotationDeg, landed: progress >= 1 };
}

/**
 * A small local-only collectible score, computed from the actual endpoint of
 * the visible flight. It does not mint XP, Coins or account-bound rewards.
 * Do not use the old independent menu-game physics for the room flight.
 */
export function roomAirplaneLandingScore(input: Pick<RoomAirplaneThrow, 'power' | 'angleDeg' | 'wind'>): number {
  const position = roomAirplanePose({ ...input, elapsedMs: ROOM_AIRPLANE_DURATION_MS });
  // Aim for the open right side of the rug, clear of the foreground table.
  return clamp(Math.round(100 - 230 * Math.abs(position.x - 0.72)), 0, 100);
}
