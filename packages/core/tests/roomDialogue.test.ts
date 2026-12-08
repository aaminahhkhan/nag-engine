import {describe, expect, it} from 'vitest';
import {queueRoomSpeech, recentRoomExits, recordRoomExit, ROOM_EXIT_MEMORY_MS, roomDialogueForVisit, roomLineReadingMs} from '../src';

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
