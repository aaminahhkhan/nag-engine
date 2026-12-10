import {describe, expect, it} from 'vitest';
import { prioritizeRoomExit,queueRoomSpeech, recentRoomExits, recordRoomExit, ROOM_EXIT_MEMORY_MS, roomDialogueForVisit, roomFirstPoke, roomLineReadingMs} from '../src';

describe('room dialogue timing and return visits',()=>{
  it('keeps the current line while preserving later beats and discarding duplicate IDs',()=>{
    const first = {id:'first',text:'I’m listening.'};
    const second = {id:'second',text:'But stop tapping me.'};
    expect(queueRoomSpeech([first],[first,second])).toEqual([first,second]);
    expect(queueRoomSpeech([first],[first,second])[0]).toBe(first);
  });
  it('allows time to read short and long lines',()=>{
    expect(roomLineReadingMs('Out.')).toBeGreaterThanOrEqual(3800);
    expect(roomLineReadingMs('Third time. I’m finishing my chapter in peace.')).toBeGreaterThan(roomLineReadingMs('Out.'));
  });
  it('changes the warning and exit for each of the first three closely repeated visits',()=>{
    const one=recordRoomExit(null,100);
    const two=recordRoomExit(one,200);
    expect(new Set([0,recentRoomExits(one,200),recentRoomExits(two,250)].map(n=>roomDialogueForVisit(n).exit)).size).toBe(3);
    expect(recentRoomExits(two,200+ROOM_EXIT_MEMORY_MS)).toBe(0);
  });
});

it('does not drop an exit on a full queue, and preserves the visible line', () => {
  const shown = { id: 'read-now', text: 'A line already being read.' };
  const pending = Array.from({length: 3}, (_, i) => ({id: 'pending-' + i, text: 'Pending ' + i}));
  const exit = {id: 'exit-now', text: 'Out. I need a minute.'};
  const full = [shown, ...pending];
  expect(queueRoomSpeech(full, [exit])).not.toContain(exit);
  const next = prioritizeRoomExit(full,exit);
  expect(next).toEqual([shown,exit]);
  expect(next[0]).toBe(shown);
  expect(prioritizeRoomExit([],exit)).toEqual([exit]);
  expect(prioritizeRoomExit(next.slice(1),exit)).toEqual([exit]);
});

it('changes early reactions by situation and tone without changing the exit line', () => {
  expect(new Set([roomFirstPoke('chair',0,0),roomFirstPoke('rug',0,0),roomFirstPoke('chair',1,0)]).size).toBe(3);
  const copies = [1,2,3].map(intensity => roomDialogueForVisit(0,intensity));
  expect(new Set(copies.map(copy => copy.warning)).size).toBe(3);
  expect(new Set(copies.map(copy => copy.exit)).size).toBe(1);
});
