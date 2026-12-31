import {describe,it,expect} from 'vitest';
import {interactWithRoom,ROOM_LIVING_DEFAULT,roomLivingFromUnknown,starterWardrobeOutfit} from '../src/game/roomLiving';
describe('living room furniture and atmosphere',()=>{
 it('does not mutate input and toggles light and curtains',()=>{
  const original=ROOM_LIVING_DEFAULT;
  const date='2026-12-09';
  const darkLamp=interactWithRoom(original,'lamp',date).state;
  expect(darkLamp).toMatchObject({lampOn:false,candleOn:true});
  expect(original).toMatchObject({lampOn:true,candleOn:true});
  const bothOff=interactWithRoom(darkLamp,'candle',date).state;
  expect(bothOff).toMatchObject({lampOn:false,candleOn:false});
  expect(interactWithRoom(bothOff,'lamp',date).state).toMatchObject({lampOn:true,candleOn:false});
  expect(interactWithRoom(bothOff,'curtains',date).state.curtainsOpen).toBe(false);
 });
 it('does not let Xs plant be overwatered on the same local day',()=>{
  const first=interactWithRoom(ROOM_LIVING_DEFAULT,'water-plant','2026-12-09');
  const repeat=interactWithRoom(first.state,'water-plant','2026-12-09');
  expect(repeat.changed).toBe(false);
  expect(repeat.state).toBe(first.state);
  expect(interactWithRoom(first.state,'water-plant','2026-12-10').changed).toBe(true);
 });
 it('migrates the old candle preference without extinguishing the wall lamp',()=>{
  expect(roomLivingFromUnknown({lampOn:false})).toMatchObject({lampOn:true,candleOn:false});
  expect(roomLivingFromUnknown({lampOn:false,candleOn:true})).toMatchObject({lampOn:false,candleOn:true});
 });
 it('handles malformed stored data safely',()=>{
  expect(roomLivingFromUnknown(null)).toBe(ROOM_LIVING_DEFAULT);
  expect(roomLivingFromUnknown({lampOn:'no',bookPage:-4,wateredOn:'2026-02-31'}))
    .toMatchObject({lampOn:true,candleOn:true,bookPage:0,wateredOn:null});
 });
 it('keeps room furniture interactions local and deterministic',()=>{
  const a=interactWithRoom(ROOM_LIVING_DEFAULT,'read-book','2026-12-09');
  expect(a.state.bookPage).toBe(1);
  expect(interactWithRoom(a.state,'mirror','2026-12-09').state.mirrorChecks).toBe(1);

 });
 it('unlocks the cupboard once on arrival and grants the starter coat without Coins',()=>{
  const original=ROOM_LIVING_DEFAULT;
  const date='2026-12-09';
  expect(starterWardrobeOutfit(original)).toBeNull();
  expect(interactWithRoom(original,'wardrobe',date).state).toBe(original);
  const arrived=interactWithRoom(original,'arrive-cupboard',date);
  expect(arrived.changed).toBe(true);
  expect(starterWardrobeOutfit(arrived.state)).toMatchObject({id:'old-olive-coat',coins:0});
  expect(interactWithRoom(arrived.state,'arrive-cupboard',date).changed).toBe(false);
  const opened=interactWithRoom(arrived.state,'wardrobe',date).state;
  expect(opened.wardrobeOpened).toBe(true);
  const reloaded=roomLivingFromUnknown(JSON.parse(JSON.stringify(opened)));
  expect(reloaded).toEqual(opened);
  expect(interactWithRoom(reloaded,'wardrobe',date).state.wardrobeOpened).toBe(false);
 });
 it('preserves open and closed legacy cupboards without forcing another unlock',()=>{
  for(const wardrobeOpened of [true,false]){
   const old=roomLivingFromUnknown({wardrobeOpened,lampOn:true});
   expect(old).toMatchObject({cupboardUnlocked:true,wardrobeOpened,lampOn:true});
   expect(starterWardrobeOutfit(old)?.coins).toBe(0);
  }
  expect(roomLivingFromUnknown(ROOM_LIVING_DEFAULT).cupboardUnlocked).toBe(false);
 });
 it('rejects impossible calendar days',()=>{
  expect(()=>interactWithRoom(ROOM_LIVING_DEFAULT,'visit','2026-02-30')).toThrow();
 });
});


it('checks the saved window without writing and opens curtains idempotently', () => {
  const closed=interactWithRoom(ROOM_LIVING_DEFAULT,'curtains','2026-12-31').state;
  expect(interactWithRoom(closed,'view-window','2026-12-31')).toEqual({
    state:closed,line:'',changed:false,
  });
  const opened=interactWithRoom(closed,'open-curtains','2026-12-31');
  expect(opened).toEqual({state:{...closed,curtainsOpen:true},line:'',changed:true});
  expect(interactWithRoom(opened.state,'open-curtains','2026-12-31')).toEqual({
    state:opened.state,line:'',changed:false,
  });
});
