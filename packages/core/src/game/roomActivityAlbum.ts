import { addKeepsake, type KeepsakeAlbum } from './keepsakeAlbum';
import { huntProgress, type HuntState } from './roomScavengerHunt';
import type { PuzzleBoxState } from './puzzleBox';
import type { RpsScore } from './rockPaperScissors';

export type RoomActivityProgress = {
  puzzle: PuzzleBoxState;
  hunt: HuntState;
  score: RpsScore;
  airplaneBest: number;
};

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
