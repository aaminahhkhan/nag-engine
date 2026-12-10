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

const caughtLines = [
  {caught:'Wait. How long have you been there?', hide:'I’m putting the mic away. That’s all.'},
  {caught:'Oh. Hi. That was… a sound check.', hide:'No, you’re not getting an encore.'},
  {caught:'You could’ve knocked, you know.', hide:'Give me a second. I’m pretending that didn’t happen.'},
  {caught:'I had one move left. Now you’ll never know it.', hide:'Don’t you dare ask for a replay.'},
];

export function micMomentLines(pick: number) {
  return caughtLines[Math.max(0,Math.min(caughtLines.length-1,Math.floor(pick*caughtLines.length)))];
}
