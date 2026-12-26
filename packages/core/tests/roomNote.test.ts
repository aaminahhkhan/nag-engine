import {describe, expect, it} from 'vitest';
import {advanceRoomNote, emptyRoomNotebook, nextRoomNote, decodeRoomNotebook, storeRoomNote} from '../src/game/roomNote';

describe('X’s optional folded-note moment', () => {
  it('lets a visitor return the note unread without annoying X', () => {
    expect(advanceRoomNote('available','take')).toEqual({stage:'held',response:'ask'});
    expect(advanceRoomNote('held','return')).toEqual({stage:'finished',response:'relieved'});
  });
  it('makes reading a separate choice and returning a read note leads to the corner', () => {
    expect(advanceRoomNote('held','read')).toEqual({stage:'read',response:'offended'});
    expect(advanceRoomNote('read','return')).toEqual({stage:'finished',response:'corner'});
  });
  it('does not skip consent steps or play consequences twice', () => {
    expect(advanceRoomNote('available','read')).toEqual({stage:'available',response:null});
    expect(advanceRoomNote('read','read')).toEqual({stage:'read',response:null});
    expect(advanceRoomNote('finished','return')).toEqual({stage:'finished',response:null});
  });

  it('keeps a returned unread note folded in the drawer after reload', () => {
    const day = '2026-12-08';
    const page = nextRoomNote(emptyRoomNotebook,day)!;
    const returned = storeRoomNote(emptyRoomNotebook,page.id,false,day);
    const reloaded = decodeRoomNotebook(JSON.stringify(returned));
    expect(reloaded.pages).toEqual([{id:page.id,read:false}]);
    expect(nextRoomNote(reloaded,day)).toBeUndefined();
    expect(nextRoomNote(reloaded,'2026-12-09')?.id).not.toBe(page.id);
    expect(storeRoomNote(reloaded,page.id,true).pages).toEqual([{id:page.id,read:true}]);
    expect(()=>decodeRoomNotebook('{')).toThrow();
  });

  it('preserves a newer encounter and prior reading when an older tab returns a note', () => {
    const notebook = storeRoomNote(emptyRoomNotebook, 'quiet-room', true, '2026-12-09');
    const merged = storeRoomNote(notebook, 'quiet-room', false, '2026-12-08');
    expect(merged).toEqual(notebook);
    expect(nextRoomNote(merged,'2026-12-08')).toBeUndefined();
    expect(nextRoomNote(merged,'2026-12-10')?.id).toBe('kept-place');
  });

});
