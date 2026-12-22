import {describe,expect,it} from 'vitest';
import {roomActivityAlbum,decodeRoomActivitySave,initialRoomActivitySave} from '../src/game/roomActivityAlbum';
import {initialPuzzleBox} from '../src/game/puzzleBox';
import {initialHunt, ROOM_HUNT_CLUES} from '../src/game/roomScavengerHunt';

const initial={
  puzzle:initialPuzzleBox(),hunt:initialHunt(),
  score:{wins:0,losses:0,draws:0},airplaneBest:0,
};
describe('shared room activity album and physical shelf',()=>{
  it('does not invent prizes for an untouched room',()=>{
    expect(roomActivityAlbum(initial).items).toEqual([]);
  });
  it('derives exactly the earned puzzle, duel, hunt and airplane items after reload',()=>{
    const saved={...initial,puzzle:{...initial.puzzle,opened:true},
      hunt:{found:ROOM_HUNT_CLUES.map(c=>c.id),finished:true},
      airplaneBest:60,score:{wins:5,losses:3,draws:1}};
    const expected=['brass-star','first-win','paper-plane','room-explorer'];
    expect(roomActivityAlbum(saved).items.map(i=>i.id)).toEqual(expected);
    expect(roomActivityAlbum(JSON.parse(JSON.stringify(saved))).items.map(i=>i.id)).toEqual(expected);
    expect(saved.score.wins).toBe(5);
  });
  it('ignores a forged finished flag and subthreshold landing',()=>{
    const album=roomActivityAlbum({...initial,hunt:{found:['ink-mark'],finished:true},airplaneBest:59});
    expect(album.items).toEqual([]);
  });
  it('distinguishes an absent save from a corrupted save',()=>{
    expect(decodeRoomActivitySave(null)).toEqual(initialRoomActivitySave());
    for(const raw of ['', '{broken', 'null', '{}', JSON.stringify({...initialRoomActivitySave(),rounds:-1})])
      expect(()=>decodeRoomActivitySave(raw)).toThrow('No memories were reset');
  });
  it('preserves a well-formed existing v1 save, including earned items',()=>{
    const saved={...initialRoomActivitySave(),rounds:1,score:{wins:1,losses:0,draws:0},airplaneBest:80};
    expect(decodeRoomActivitySave(JSON.stringify(saved))).toEqual(saved);
    expect(roomActivityAlbum(decodeRoomActivitySave(JSON.stringify(saved))).items.map(i=>i.id)).toEqual(['first-win','paper-plane']);
  });
});
