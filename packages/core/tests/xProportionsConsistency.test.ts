import {describe,it,expect} from 'vitest';
import {DEFAULT_X_BODY,frameForX,xRoomToViewport} from '../src/game/xProportions';
describe('X consistent proportions',()=>{
 it('preserves width and fixed scale across poses',()=>{
  for(const pose of ['sit','stand','walk','turn','rise','settle'] as const){
   const f=frameForX(pose,150);
   expect(f.width).toBe(DEFAULT_X_BODY.width);
   expect(f.left+f.width/2).toBe(150);
   expect(f.scale).toBe(1);
   expect(f.top+f.height).toBe(f.footY);
  }
 });
 it('anchors seated X to chair and standing X to floor',()=>{
  expect(frameForX('sit',150).footY).toBe(DEFAULT_X_BODY.chairSeatY);
  expect(frameForX('walk',150).footY).toBe(DEFAULT_X_BODY.floorY);
 });
 it('scales the whole frame uniformly for viewport',()=>{
  const f=frameForX('stand',150),scaled=xRoomToViewport(f,0.5);
  expect(scaled.width).toBe(f.width/2);
  expect(scaled.height).toBe(f.height/2);
  expect(scaled.footY).toBe(f.footY/2);
 });
 it('rejects impossible geometry',()=>{
  expect(()=>frameForX('stand',150,{...DEFAULT_X_BODY,seatedHeight:120})).toThrow();
  expect(()=>frameForX('sit',150,{...DEFAULT_X_BODY,chairSeatY:300})).toThrow();
 });
});
