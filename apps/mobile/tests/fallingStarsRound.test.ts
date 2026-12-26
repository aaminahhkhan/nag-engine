import {describe,expect,it} from 'vitest';
import {catchRoomStar,readBestStarScore,starRoundAt,startStarRound,STAR_SLOT_MS,STAR_ROUND_MS} from '../src/components/fallingStarsRound';

describe('falling stars round',()=>{
  it('makes each visible star worth exactly one catch even on a fast double-tap',()=>{
    const start=startStarRound(1000);
    const first=catchRoomStar(start,0,1020);
    expect(first.score).toBe(1);
    expect(catchRoomStar(first,0,1021)).toBe(first);
    expect(starRoundAt(first,1020).slot).toBeNull();
    expect(catchRoomStar(first,1,1000+STAR_SLOT_MS).score).toBe(2);
  });
  it('rejects a stale target after the tick or expired clock',()=>{
    const start=startStarRound(1000);
    expect(catchRoomStar(start,0,1000+STAR_SLOT_MS)).toBe(start);
    expect(starRoundAt(start,1000+STAR_ROUND_MS)).toEqual({remaining:0,slot:null});
    expect(catchRoomStar(start,Math.floor(STAR_ROUND_MS/STAR_SLOT_MS),1000+STAR_ROUND_MS)).toBe(start);
  });
  it('keeps existing score values, including scores above the new round maximum',()=>{
    expect(readBestStarScore('34')).toBe(34);
    expect(readBestStarScore(null)).toBe(0);
  });
  it('distinguishes a new game from unreadable persisted bytes',()=>{
    for(const raw of ['-1','2.5','','damaged','1e2']) expect(()=>readBestStarScore(raw)).toThrow('Unreadable');
  });
});
