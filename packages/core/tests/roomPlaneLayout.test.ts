import { describe, expect, it } from 'vitest';
import { airplaneFrame, planeOnRoomArt, roomFoldedPlane, roomPaperBasket } from '../src';

describe('paper plane in the actual room',()=>{
  it('starts at the desk and aims at the basket on the rug',()=>{
    expect(planeOnRoomArt(airplaneFrame({power:.7,angleDeg:40,wind:0,elapsedMs:0}))).toEqual(roomFoldedPlane);
    expect(planeOnRoomArt({x:.82,y:.88}).x).toBeCloseTo(roomPaperBasket.x);
    expect(planeOnRoomArt({x:.82,y:.88}).y).toBeCloseTo(roomPaperBasket.y);
  });
  it('starts from X’s hand and still lands at the same basket',()=>{
    const palm={x:.52,y:.56};
    expect(planeOnRoomArt({x:.1,y:.77},palm)).toEqual(palm);
    expect(planeOnRoomArt({x:.82,y:.88},palm).x).toBeCloseTo(roomPaperBasket.x);
    expect(planeOnRoomArt({x:.82,y:.88},palm).y).toBeCloseTo(roomPaperBasket.y);
  });
  it('stays inside the frame and above the floor for the whole flight',()=>{
    for(let elapsedMs=0;elapsedMs<=2500;elapsedMs+=25){
      const point=planeOnRoomArt(airplaneFrame({power:1,angleDeg:52,wind:-.8,elapsedMs}));
      expect(point.x).toBeGreaterThanOrEqual(.18);
      expect(point.x).toBeLessThanOrEqual(.93);
      expect(point.y).toBeGreaterThanOrEqual(.12);
      expect(point.y).toBeLessThanOrEqual(roomPaperBasket.y);
    }
  });
});
