import {describe,expect,it} from 'vitest';
import {roomActivityAlbum,decodeRoomActivitySave,initialRoomActivitySave,mergeRoomActivityProgress} from '../src/game/roomActivityAlbum';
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
  it('keeps earned puzzle and flight progress when an older room touches a dial',()=>{
    const before=initialRoomActivitySave();
    const solved={...before,puzzle:{dials:[2,0,3] as const,opened:true,attempts:1},airplaneBest:81};
    const stale={...before,puzzle:{...before.puzzle,dials:[1,0,0] as const}};
    const merged=mergeRoomActivityProgress(solved,before,stale);
    expect(merged.puzzle).toEqual(solved.puzzle);
    expect(merged.airplaneBest).toBe(81);
    expect(roomActivityAlbum(merged).items.map(item=>item.id)).toEqual(['brass-star','paper-plane']);
  });
  it('keeps the results of both rooms and combines separately discovered clues',()=>{
    const before={...initialRoomActivitySave(),rounds:3,score:{wins:1,losses:1,draws:1}};
    const first={...before,rounds:4,score:{wins:2,losses:1,draws:1},
      hunt:{found:['ink-mark'],finished:false}};
    const second={...before,rounds:4,score:{wins:1,losses:1,draws:2},
      hunt:{found:['rain-note'],finished:false}};
    const merged=mergeRoomActivityProgress(first,before,second);
    expect(merged.rounds).toBe(5);
    expect(merged.score).toEqual({wins:2,losses:1,draws:2});
    expect(merged.hunt).toEqual({found:['ink-mark','rain-note'],finished:false});
    expect(mergeRoomActivityProgress(merged,second,{...second,hunt:{found:['rain-note','folded-page'],finished:false}}).score)
      .toEqual(merged.score);
  });
});
