import {describe,expect,it} from 'vitest';
import {clipRoomWindowStroke as clip,roomWindowGlass as glass} from '../src/game/roomWindowGlass';

const point=(x:number,y:number)=>({x:(x-glass.x)/glass.width,y:(y-glass.y)/glass.height});
describe('drawing on the painted window',()=>{
  it('leaves the wood between the two glass panes untouched',()=>{
    const pieces=clip(point(44,143),point(117,143));
    expect(pieces).toHaveLength(2);
    expect(pieces[0][1].x).toBeLessThan(pieces[1][0].x);
    expect(pieces[0][0].x).toBeGreaterThan(0);
    expect(pieces[1][1].x).toBeLessThan(1);
  });
  it('leaves the frame and curtains untouched',()=>{
    expect(clip(point(81,112),point(81,208))).toEqual([]);
    expect(clip(point(47,114),point(52,116))).toEqual([]);
  });
  it('ignores zero-length and invalid input',()=>{
    expect(clip(point(65,143),point(65,143))).toEqual([]);
    expect(clip({x:NaN,y:1},point(65,143))).toEqual([]);
  });
});
