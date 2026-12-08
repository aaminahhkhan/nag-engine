import {describe,expect,it} from 'vitest';
import {emptySurpriseLedger,enterRoomSurprise,readSurpriseLedger, windowMomentLine} from '../src';

describe('quiet room surprises',()=>{
  it('does not play on the first visits, and limits the encounter to once a day',()=>{
    let ledger=emptySurpriseLedger;
    const plays:number[]=[];
    for(let visit=1;visit<=20;visit++){
      const next=enterRoomSurprise(ledger,'2026-12-08','sample');
      ledger=next.ledger;
      if(next.moment==='mic') plays.push(visit);
    }
    expect(plays).toHaveLength(1);
    expect(plays[0]).toBeGreaterThanOrEqual(6);
    expect(enterRoomSurprise(ledger,'2026-12-09','sample',{hour:22,trust:29}).moment).toBe('window');
    expect(enterRoomSurprise(ledger,'2026-12-09','sample',{hour:12,trust:29}).moment).toBe('mic');
    expect(windowMomentLine(29)).not.toEqual(windowMomentLine(20));
  });
  it('restores a good ledger and treats bad data as empty',()=>{
    expect(readSurpriseLedger(JSON.stringify({visits:8,shownAtVisit:7,shownOn:'2026-12-08'})))
      .toEqual({visits:8,shownAtVisit:7,shownOn:'2026-12-08'});
    expect(readSurpriseLedger('{"visits":-5}')).toEqual(emptySurpriseLedger);
  });
});
