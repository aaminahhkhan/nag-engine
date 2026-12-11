import {describe,expect,it} from 'vitest';
import {ROOM_AIRPLANE_DURATION_MS,roomAirplanePose,roomAirplaneLandingScore} from '../src/game/roomAirplaneFlight';
describe('physical paper airplane crossing the room',()=>{
  const launch={elapsedMs:0,power:0.8,angleDeg:45,wind:0};
  it('begins at Xs actual desk rather than a game result card',()=>{
    expect(roomAirplanePose(launch)).toMatchObject({x:0.25,y:0.51,landed:false});
  });
  it('has real intermediate airborne frames above the desk and advances across the room',()=>{
    const a=roomAirplanePose({...launch,elapsedMs:ROOM_AIRPLANE_DURATION_MS/4});
    const b=roomAirplanePose({...launch,elapsedMs:ROOM_AIRPLANE_DURATION_MS/2});
    expect(a.x).toBeGreaterThan(0.25);
    expect(b.x).toBeGreaterThan(a.x);
    expect(a.y).toBeLessThan(0.51);
    expect(b.y).toBeLessThan(0.51);
    expect(a.landed).toBe(false);
  });
  it('settles on the actual floor at a stable endpoint',()=>{
    const end=roomAirplanePose({...launch,elapsedMs:ROOM_AIRPLANE_DURATION_MS});
    expect(end.y).toBeCloseTo(0.75);
    expect(end.landed).toBe(true);
    expect(roomAirplanePose({...launch,elapsedMs:ROOM_AIRPLANE_DURATION_MS+10000})).toEqual(end);
  });
  it('aim/power alter flight while staying inside the visible room',()=>{
    const soft=roomAirplanePose({...launch,power:0.4,angleDeg:15,elapsedMs:800});
    const hard=roomAirplanePose({...launch,power:1,angleDeg:75,elapsedMs:800});
    expect(hard.x).toBeGreaterThan(soft.x);
    expect(hard.y).toBeLessThan(soft.y);
    for(const state of [soft,hard]) {
      expect(state.x).toBeGreaterThanOrEqual(0);
      expect(state.x).toBeLessThanOrEqual(1);
      expect(state.y).toBeGreaterThanOrEqual(0);
      expect(state.y).toBeLessThanOrEqual(1);
    }
  });
  it('leaves enough floor clearance from the front table at all throw powers',()=>{
    for(const power of [.4,.8,1]) for(const wind of [-1,0,1]){
      const end=roomAirplanePose({...launch,power,wind,elapsedMs:ROOM_AIRPLANE_DURATION_MS});
      expect(end.x).toBeGreaterThan(.65);
      expect(end.x).toBeLessThan(.84);
    }
  });
  it('scores the real visible landing position, not a separate card simulation',()=>{
    const first=roomAirplaneLandingScore({power:.8,angleDeg:40,wind:.08});
    expect(first).toBeGreaterThanOrEqual(60);
    expect(first).toBeLessThanOrEqual(100);
    expect(roomAirplaneLandingScore({power:.8,angleDeg:40,wind:.08})).toBe(first);
    const soft=roomAirplaneLandingScore({power:.4,angleDeg:40,wind:0});
    expect(soft).not.toBe(first);
  });
  it('rejects invalid parameters',()=>{
    expect(()=>roomAirplanePose({...launch,elapsedMs:NaN})).toThrow();
  });
});
