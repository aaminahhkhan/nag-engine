import {describe,it,expect} from 'vitest';
import {initialRoomNavigation,navigateRoom,toggleRoomSide,objectIsVisible} from '../src/game/roomNavigation';
describe('two-sided room navigation',()=>{
 it('toggles both ways and counts only real transitions',()=>{
  const first=initialRoomNavigation();
  const second=toggleRoomSide(first);
  expect(second).toEqual({side:'window',previousSide:'desk',transitions:1});
  expect(toggleRoomSide(second).side).toBe('desk');
  expect(navigateRoom(second,'window')).toBe(second);
  expect(first.side).toBe('desk');
 });
 it('shows only objects belonging to the selected room side',()=>{
  expect(objectIsVisible('desk','cupboard')).toBe(true);
  expect(objectIsVisible('window','cupboard')).toBe(false);
  expect(objectIsVisible('window','bed')).toBe(true);
 });
});
