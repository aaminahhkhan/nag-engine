/** Original paper-airplane room minigame. All coordinates are normalized 0..1. */
export type AirplaneFlight = Readonly<{
  x: number; y: number; rotationDeg: number; finished: boolean; score: number;
}>;
export type AirplaneThrow = Readonly<{
  power: number; angleDeg: number; wind: number; elapsedMs: number;
}>;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/**
 * Pure, deterministic trajectory so web and native render the same throw.
 * Launch from bottom-left; finish on collision or after 2.5 seconds.
 * No coins or essential task features depend on this optional minigame.
 */
export function airplaneFrame(input: AirplaneThrow): AirplaneFlight {
  const { power, angleDeg, wind, elapsedMs } = input;
  if (![power, angleDeg, wind, elapsedMs].every(Number.isFinite)) {
    throw new Error('Airplane inputs must be finite');
  }
  const p = clamp(power, 0, 1);
  const angle = clamp(angleDeg, 5, 80) * Math.PI / 180;
  const breeze = clamp(wind, -1, 1);
  const t = clamp(elapsedMs, 0, 2500) / 1000;
  const vx = (0.17 + p * 0.27) * Math.cos(angle) + breeze * 0.055;
  const vy = (0.17 + p * 0.27) * Math.sin(angle);
  const rawX = 0.1 + vx * t;
  const rawY = 0.77 - vy * t + 0.13 * t * t;
  const finished = t >= 2.5 || rawX >= 0.95 || rawY >= 0.88 || rawY <= 0.08;
  const x = clamp(rawX, 0.05, 0.95);
  const y = clamp(rawY, 0.08, 0.88);
  const rotationDeg = Math.atan2(-vy + 0.26 * t, Math.max(0.01, vx)) * 180 / Math.PI;
  // Landing closer to the paper basket at x=.82 scores better.
  const score = finished ? Math.max(0, Math.round(100 * (1 - Math.abs(x - 0.82) / 0.72))) : 0;
  return { x, y, rotationDeg, finished, score };
}
