import {describe,it,expect} from 'vitest';
import {initialPuzzleBox,rotatePuzzleDial,tryOpenPuzzleBox} from '../src/game/puzzleBox';
describe('puzzle box',()=>{
 it('cycles dials without mutating state',()=>{
  const a=initialPuzzleBox();const b=rotatePuzzleDial(a,0);
  expect(a.dials).toEqual([0,0,0]);expect(b.dials).toEqual([1,0,0]);
  let c=b;for(let i=0;i<3;i++) c=rotatePuzzleDial(c,0);
  expect(c.dials[0]).toBe(0);
 });
 it('opens only on the correct combination and locks when open',()=>{
  let s=initialPuzzleBox();s=tryOpenPuzzleBox(s);expect(s.opened).toBe(false);
  for(let i=0;i<2;i++) s=rotatePuzzleDial(s,0);
  for(let i=0;i<3;i++) s=rotatePuzzleDial(s,2);
  s=tryOpenPuzzleBox(s);expect(s.opened).toBe(true);expect(s.attempts).toBe(2);
  expect(rotatePuzzleDial(s,1)).toBe(s);
 });
});
