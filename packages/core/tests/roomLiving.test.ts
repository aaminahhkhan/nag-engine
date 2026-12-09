import {describe,it,expect} from 'vitest';
import {interactWithRoom,ROOM_LIVING_DEFAULT,roomLivingFromUnknown} from '../src/game/roomLiving';
describe('living room furniture and atmosphere',()=>{
 it('does not mutate input and toggles light and curtains',()=>{
  const original=ROOM_LIVING_DEFAULT;
  const lit=interactWithRoom(original,'lamp','2026-12-09').state;
  expect(lit.lampOn).toBe(true);
  expect(original.lampOn).toBe(false);
  expect(interactWithRoom(lit,'curtains','2026-12-09').state.curtainsOpen).toBe(false);
 });
 it('does not let Xs plant be overwatered on the same local day',()=>{
  const first=interactWithRoom(ROOM_LIVING_DEFAULT,'water-plant','2026-12-09');
  const repeat=interactWithRoom(first.state,'water-plant','2026-12-09');
  expect(repeat.changed).toBe(false);
  expect(repeat.state).toBe(first.state);
  expect(interactWithRoom(first.state,'water-plant','2026-12-10').changed).toBe(true);
 });
 it('handles malformed stored data safely',()=>{
  expect(roomLivingFromUnknown(null)).toBe(ROOM_LIVING_DEFAULT);
  expect(roomLivingFromUnknown({lampOn:'no',bookPage:-4,wateredOn:'2026-02-31'}))
    .toMatchObject({lampOn:false,bookPage:0,wateredOn:null});
 });
 it('keeps room furniture interactions local and deterministic',()=>{
  const a=interactWithRoom(ROOM_LIVING_DEFAULT,'read-book','2026-12-09');
  expect(a.state.bookPage).toBe(1);
  expect(interactWithRoom(a.state,'mirror','2026-12-09').state.mirrorChecks).toBe(1);
  expect(interactWithRoom(a.state,'wardrobe','2026-12-09').state.wardrobeOpened).toBe(true);
 });
 it('rejects impossible calendar days',()=>{
  expect(()=>interactWithRoom(ROOM_LIVING_DEFAULT,'visit','2026-02-30')).toThrow();
 });
});
