import {describe,expect,it} from 'vitest';
import {createRoomVisitRecorder,emptySurpriseLedger,enterRoomSurprise,readSurpriseLedger, windowMomentLine} from '../src';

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
    expect(enterRoomSurprise(ledger,'2026-12-09','sample',{hour:12,trust:20}).moment).toBe('mic');
    expect(windowMomentLine(29)).not.toEqual(windowMomentLine(20));
  });
  it('offers a paper star after a previous encounter and alternates back next time',()=>{
    const old={visits:15,shownAtVisit:8,shownOn:'2026-12-08',lastMoment:'mic' as const};
    expect(enterRoomSurprise(old,'2026-12-09','sample',{hour:12,trust:20}).moment).toBe('mic');
    const star=enterRoomSurprise(old,'2026-12-09','sample',{hour:12,trust:29});
    expect(star.moment).toBe('star');
    expect(enterRoomSurprise(star.ledger,'2026-12-09','sample',{hour:12,trust:29}).moment).toBeNull();
    expect(enterRoomSurprise({...star.ledger,visits:23},'2026-12-10','sample',{hour:12,trust:29}).moment).toBe('mic');
  });
  it('rarely offers the mat nap after an earlier window encounter',()=>{
    const window={visits:15,shownAtVisit:8,shownOn:'2026-12-08',lastMoment:'window' as const};
    expect(enterRoomSurprise(window,'2026-12-09','sample',{hour:21,trust:32}).moment).toBe('window');
    expect(enterRoomSurprise(window,'2026-12-09','sample',{hour:22,trust:26}).moment).toBe('window');
    expect(enterRoomSurprise({...window,visits:14},'2026-12-09','sample',{hour:22,trust:27}).moment).toBeNull();
    const nap=enterRoomSurprise(window,'2026-12-09','sample',{hour:22,trust:27});
    expect(nap.moment).toBe('nap');
    expect(readSurpriseLedger(JSON.stringify(nap.ledger)).lastMoment).toBe('nap');
    expect(enterRoomSurprise(nap.ledger,'2026-12-09','sample',{hour:23,trust:27}).moment).toBeNull();
    expect(enterRoomSurprise({...nap.ledger,visits:23},'2026-12-10','sample',{hour:0,trust:27}).moment).toBe('window');
  });
  it('uses the same trust boundary for familiar dialogue, stars and naps without locking basic encounters',()=>{
    const previous={visits:15,shownAtVisit:8,shownOn:'2026-12-08',lastMoment:'window' as const};
    const day='2026-12-09';
    for(const trust of [undefined,26,Number.NaN,Number.POSITIVE_INFINITY]) {
      expect(enterRoomSurprise(previous,day,'sample',{hour:12,trust}).moment).toBe('mic');
      expect(enterRoomSurprise(previous,day,'sample',{hour:22,trust}).moment).toBe('window');
      expect(windowMomentLine(trust ?? 0)).toBe(windowMomentLine(26));
    }
    expect(enterRoomSurprise(previous,day,'sample',{hour:12,trust:27}).moment).toBe('star');
    expect(enterRoomSurprise(previous,day,'sample',{hour:22,trust:27}).moment).toBe('nap');
    expect(windowMomentLine(27)).not.toBe(windowMomentLine(26));
  });
  it('restores a good ledger and treats bad data as empty',()=>{
    expect(readSurpriseLedger(JSON.stringify({visits:8,shownAtVisit:7,shownOn:'2026-12-08'})))
      .toEqual({visits:8,shownAtVisit:7,shownOn:'2026-12-08'});
    expect(readSurpriseLedger('{"visits":-5}')).toEqual(emptySurpriseLedger);
  });
});

it('keeps an eligible surprise for a later visit when the current visit is busy', () => {
  const ledger = { visits: 21, shownAtVisit: 13, shownOn: '2026-12-08', lastMoment: 'window' as const };
  const busy = enterRoomSurprise(ledger, '2026-12-09', 'test', { hour: 23, trust: 31, allowSurprise: false });
  expect(busy.moment).toBeNull();
  expect(busy.ledger).toEqual({ ...ledger, visits: 22 });
  const later = enterRoomSurprise(busy.ledger, '2026-12-09', 'test', { hour: 23, trust: 31 });
  expect(later.moment).toBe('nap');
  expect(later.ledger).toEqual({ visits: 23, shownAtVisit: 23, shownOn: '2026-12-09', lastMoment: 'nap' });
  expect(enterRoomSurprise(later.ledger, '2026-12-09', 'test', { hour: 23, trust: 31 }).moment).toBeNull();
});

describe('recording overlapping room visits', () => {
  const previous = { visits: 21, shownAtVisit: 13, shownOn: '2026-12-08', lastMoment: 'window' as const };
  const day = '2026-12-09';
  const decide = (before: typeof emptySurpriseLedger) => enterRoomSurprise(before, day, 'test', { hour: 23, trust: 31 });

  it('counts quick re-entry once without replaying the scene during a slow write', async () => {
    let disk = JSON.stringify(previous);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let writing!: () => void;
    const started = new Promise<void>(resolve => { writing = resolve; });
    let reads = 0;
    const record = createRoomVisitRecorder({
      getItem: async () => { reads++; return disk; },
      setItem: async (_, value) => { writing(); await gate; disk = value; },
    });
    const moments: unknown[] = [];
    const visit = (before: typeof emptySurpriseLedger) => {
      const next = decide(before);
      moments.push(next.moment);
      return next.ledger;
    };
    const first = record('room-a', () => true, visit);
    await started;
    expect(moments).toEqual(['nap']);
    let closed = false;
    const brieflyOpened = record('room-a', () => !closed, visit);
    closed = true;
    const second = record('room-a', () => true, visit);
    expect(reads).toBe(1);
    release();
    await Promise.all([first, brieflyOpened, second]);
    expect(reads).toBe(2);
    expect(moments).toEqual(['nap', null]);
    expect(readSurpriseLedger(disk)).toEqual({ visits: 23, shownAtVisit: 22, shownOn: day, lastMoment: 'nap' });
  });

  it('remembers a seen scene after a failed write and keeps accounts separate', async () => {
    const disk = new Map([['room-a',JSON.stringify(previous)],['room-b',JSON.stringify(previous)]]);
    let fail = true;
    const record = createRoomVisitRecorder({
      getItem: async key => disk.get(key) ?? null,
      setItem: async (key, value) => {
        if (key === 'room-a' && fail) { fail = false; throw Error('offline storage'); }
        disk.set(key, value);
      },
    });
    const moments: unknown[] = [];
    const visit = (before: typeof emptySurpriseLedger) => {
      const next = decide(before);
      moments.push(next.moment);
      return next.ledger;
    };
    await record('room-a', () => true, visit);
    await record('room-b', () => true, visit);
    await record('room-a', () => true, visit);
    expect(moments).toEqual(['nap', 'nap', null]);
    expect(readSurpriseLedger(disk.get('room-a') ?? null).visits).toBe(23);
    expect(readSurpriseLedger(disk.get('room-b') ?? null).visits).toBe(22);
  });
});
