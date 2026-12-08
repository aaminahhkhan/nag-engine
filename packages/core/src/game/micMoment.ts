export const MIC_MOMENT_TIMING = {
  caughtAt: 2200,
  dashAt: 5500,
  hiddenAt: 6050,
  endAt: 10_050,
} as const;
export type MicMomentBeat = 'dance' | 'caught' | 'dash' | 'hide' | 'done';

export function micMomentBeatAt(elapsedMs: number, reduceMotion = false): MicMomentBeat {
  if (elapsedMs >= MIC_MOMENT_TIMING.endAt) return 'done';
  if (elapsedMs >= MIC_MOMENT_TIMING.hiddenAt || (reduceMotion && elapsedMs >= MIC_MOMENT_TIMING.dashAt)) return 'hide';
  if (elapsedMs >= MIC_MOMENT_TIMING.dashAt) return 'dash';
  return elapsedMs >= MIC_MOMENT_TIMING.caughtAt ? 'caught' : 'dance';
}
