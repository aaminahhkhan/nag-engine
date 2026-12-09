import { describe,it,expect } from 'vitest';
import { addRainStroke,undoRainStroke,clearRainDrawing,rainDrawingSummary } from '../src/game/rainWindowDrawing';
describe('rainy window drawing',()=>{
 it('stores bounded strokes without mutating original',()=>{
  const original=clearRainDrawing(0);
  const next=addRainStroke(original,[{x:-1,y:0.5},{x:2,y:3}],100);
  expect(original.strokes).toHaveLength(0);
  expect(next.strokes[0].points).toEqual([{x:0,y:0.5},{x:1,y:1}]);
  expect(rainDrawingSummary(next)).toEqual({strokes:1,points:2,empty:false});
 });
 it('supports undo and clear',()=>{
  const a=addRainStroke(clearRainDrawing(0),[{x:0,y:0},{x:1,y:1}],1);
  expect(undoRainStroke(a,2).strokes).toHaveLength(0);
  expect(clearRainDrawing(3).strokes).toHaveLength(0);
 });
 it('rejects invalid input',()=>{
  expect(()=>addRainStroke(clearRainDrawing(0),[{x:0,y:0}],1)).toThrow();
  expect(()=>addRainStroke(clearRainDrawing(0),[{x:NaN,y:0},{x:0,y:1}],1)).toThrow();
 });
});
