import { addKeepsake, type KeepsakeAlbum } from './keepsakeAlbum';
import { huntProgress, initialHunt, type HuntState } from './roomScavengerHunt';
import { initialPuzzleBox, type PuzzleBoxState } from './puzzleBox';
import type { RpsScore } from './rockPaperScissors';

export type RoomActivityProgress = {
  puzzle: PuzzleBoxState;
  hunt: HuntState;
  score: RpsScore;
  airplaneBest: number;
};

export type RoomActivitySave = RoomActivityProgress & { rounds: number };

export function initialRoomActivitySave(): RoomActivitySave {
  return {puzzle:initialPuzzleBox(),hunt:initialHunt(),score:{wins:0,losses:0,draws:0},rounds:0,airplaneBest:0};
}

/** An absent save is a new room. A damaged existing save is not a new room:
 * reject it so a subsequent game action cannot silently overwrite memories. */
export function decodeRoomActivitySave(raw:string|null):RoomActivitySave {
  if(raw===null)return initialRoomActivitySave();
  try {
    const d=JSON.parse(raw) as Partial<RoomActivitySave>;
    const p=d.puzzle,h=d.hunt,score=d.score;
    if(!p||!Array.isArray(p.dials)||p.dials.length!==3||
      p.dials.some(n=>!Number.isInteger(n)||n<0||n>3)||
      typeof p.opened!=='boolean'||!Number.isSafeInteger(p.attempts)||p.attempts<0||
      !h||!Array.isArray(h.found)||h.found.some(id=>typeof id!=='string')||
      !score||![score.wins,score.losses,score.draws].every(n=>Number.isSafeInteger(n)&&n>=0)||
      !Number.isSafeInteger(d.rounds)||(d.rounds??-1)<0||
      !Number.isFinite(d.airplaneBest)||(d.airplaneBest??-1)<0)throw new Error('Invalid save');
    return d as RoomActivitySave;
  }catch{throw new Error('Saved room progress could not be read safely. No memories were reset.');}
}

/** Apply progress since this room's last local snapshot to the stored room.
 * A stale room can add a real round or discovery, but cannot relock a box. */
export function mergeRoomActivityProgress(latest:RoomActivitySave,before:RoomActivitySave,after:RoomActivitySave):RoomActivitySave {
  const found=[...new Set([...latest.hunt.found,...after.hunt.found])];
  const hunt={found,finished:false};
  const puzzle=latest.puzzle.opened||before.puzzle===after.puzzle
    ? latest.puzzle
    : {...after.puzzle,attempts:latest.puzzle.attempts+after.puzzle.attempts-before.puzzle.attempts};
  return {...latest,puzzle,
    rounds:latest.rounds+after.rounds-before.rounds,
    score:{
      wins:latest.score.wins+after.score.wins-before.score.wins,
      losses:latest.score.losses+after.score.losses-before.score.losses,
      draws:latest.score.draws+after.score.draws-before.score.draws,
    },
    hunt:{...hunt,finished:huntProgress(hunt).complete},
  };
}

/** The album and physical shelf are the same projection of earned local progress.
 * No new prizes, separate inventory, currency or inferred timestamps.
 */
export function roomActivityAlbum(data:RoomActivityProgress):KeepsakeAlbum {
  let book:KeepsakeAlbum={items:[]};
  if(data.score.wins>0)book=addKeepsake(book,{
    id:'first-win',kind:'milestone',title:'First victory',
    note:'X: “I let you win. Obviously.”',earnedAt:0,
  });
  if(data.puzzle.opened)book=addKeepsake(book,{
    id:'brass-star',kind:'discovery',title:'The brass star',
    note:'Found inside X’s three-dial puzzle box.',earnedAt:0,
  });
  if(huntProgress(data.hunt).complete)book=addKeepsake(book,{
    id:'room-explorer',kind:'discovery',title:'Room explorer',
    note:'Five small secrets, all found.',earnedAt:0,
  });
  if(data.airplaneBest>=60)book=addKeepsake(book,{
    id:'paper-plane',kind:'paper-star',title:'Paper pilot',
    note:'A pretty decent landing. X almost looked impressed.',earnedAt:0,
  });
  return book;
}
