import {describe,expect,it} from 'vitest';
import {MIC_MOMENT_TIMING, micMomentBeatAt, micMomentLines} from '../src';

describe('microphone scene beats',()=>{
  it('uses a caught pose before a visible dash to the chair',()=>{
    expect(micMomentBeatAt(0)).toBe('dance');
    expect(micMomentBeatAt(MIC_MOMENT_TIMING.caughtAt)).toBe('caught');
    expect(micMomentBeatAt(MIC_MOMENT_TIMING.dashAt)).toBe('dash');
    expect(micMomentBeatAt(MIC_MOMENT_TIMING.hiddenAt)).toBe('hide');
    expect(micMomentBeatAt(MIC_MOMENT_TIMING.endAt)).toBe('done');
  });
  it('leaves time for each line and skips the dash with reduced motion',()=>{
    expect(MIC_MOMENT_TIMING.dashAt-MIC_MOMENT_TIMING.caughtAt).toBeGreaterThanOrEqual(3000);
    expect(MIC_MOMENT_TIMING.endAt-MIC_MOMENT_TIMING.hiddenAt).toBeGreaterThanOrEqual(3500);
    expect(micMomentBeatAt(MIC_MOMENT_TIMING.dashAt,true)).toBe('hide');
  });
});


it('chooses different caught-and-hiding pairs across replays', () => {
  const pairs = [0,.25,.5,.75].map(micMomentLines);
  expect(new Set(pairs.map(x=>x.caught)).size).toBe(4);
  expect(new Set(pairs.map(x=>x.hide)).size).toBe(4);
});
