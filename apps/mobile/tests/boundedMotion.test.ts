import {describe,expect,it} from 'vitest';
import {boundedCubicOut,startBoundedMotion,type MotionEnvironment} from '../src/lib/boundedMotion';

function harness(initial=0){
  let now=initial,visible=true,nextId=0;
  const frames=new Map<number,()=>void>(),listeners=new Set<()=>void>(),values:number[]=[];
  const env:MotionEnvironment={
    now:()=>now,visible:()=>visible,
    requestFrame:cb=>{frames.set(++nextId,cb);return nextId;},
    cancelFrame:id=>{frames.delete(id);},
    onInterrupt:cb=>{listeners.add(cb);return()=>{listeners.delete(cb);};}
  };
  function frameAt(at:number){now=at;const active=[...frames.values()];frames.clear();active.forEach(cb=>cb());}
  function interrupt(){[...listeners].forEach(cb=>cb());}
  return {env,values,frames,listeners,frameAt,interrupt,setVisible:(v:boolean)=>{visible=v;},update:(v:number)=>values.push(v)};
}
describe('bounded presentation motion',()=>{
 it('keeps cubic easing and exact 185 ms completion, independent of civil clock',()=>{
  const h=harness(1000);startBoundedMotion(0,1,185,h.update,h.env);
  h.frameAt(1016);h.frameAt(1048);h.frameAt(1120);h.frameAt(1185);
  expect(h.values).toHaveLength(5);expect(h.values[1]).toBeCloseTo(1-Math.pow(1-16/185,3),10);
  expect(h.values).toEqual([...h.values].sort((a,b)=>a-b));expect(h.values[4]).toBe(1);
  expect(h.frames.size).toBe(0);expect(h.listeners.size).toBe(0);
 });
 it('handles decreasing bars monotonically, with exact target after a delayed frame',()=>{
  const h=harness();startBoundedMotion(90,20,280,h.update,h.env);
  h.frameAt(70);h.frameAt(140);h.frameAt(310);
  expect(h.values).toEqual([...h.values].sort((a,b)=>b-a));expect(h.values.at(-1)).toBe(20);
  expect(h.values.every(n=>n>=20&&n<=90)).toBe(true);
 });
 it('settles on a visibility or focus interruption, without replay or retained listeners',()=>{
  const h=harness();startBoundedMotion(0,1,185,h.update,h.env);h.frameAt(16);
  const stale=[...h.frames.values()][0];h.setVisible(false);h.interrupt();
  expect(h.values.at(-1)).toBe(1);expect(h.frames.size).toBe(0);expect(h.listeners.size).toBe(0);
  const count=h.values.length;h.setVisible(true);h.interrupt();h.frameAt(24);stale();
  expect(h.values).toHaveLength(count);
 });
 it('settles on a broken monotonic clock or hidden frame instead of extrapolating',()=>{
  for(const bad of [-1,Number.NaN,Number.POSITIVE_INFINITY]){
   const h=harness();startBoundedMotion(0,1,185,h.update,h.env);h.frameAt(16);h.frameAt(bad);
   expect(h.values.at(-1)).toBe(1);expect(h.values.every(v=>v>=0&&v<=1)).toBe(true);expect(h.frames.size).toBe(0);
  }
  const h=harness();startBoundedMotion(0,1,185,h.update,h.env);h.setVisible(false);h.frameAt(16);
  expect(h.values.at(-1)).toBe(1);expect(h.listeners.size).toBe(0);
 });
 it('starts settled when hidden, already at the target or motion duration is zero',()=>{
  const h=harness();h.setVisible(false);startBoundedMotion(0,1,185,h.update,h.env);expect(h.values).toEqual([1]);expect(h.frames.size).toBe(0);
  h.setVisible(true);startBoundedMotion(1,1,185,h.update,h.env);startBoundedMotion(0,1,0,h.update,h.env);
  expect(h.values).toEqual([1,1,1]);expect(h.listeners.size).toBe(0);
 });
 it('cancellation cannot overwrite a newer route or reanimate after a stale frame',()=>{
  const h=harness();const stop=startBoundedMotion(0,1,185,h.update,h.env);h.frameAt(16);
  const stale=[...h.frames.values()][0];stop();stop();const valueCount=h.values.length;
  stale();h.interrupt();h.frameAt(80);expect(h.values).toHaveLength(valueCount);expect(h.listeners.size).toBe(0);
  startBoundedMotion(0,1,185,h.update,h.env);stale();h.frameAt(265);expect(h.values.at(-1)).toBe(1);
 });
 it('bounds pathological easing input and invalid presentation values',()=>{
  expect(boundedCubicOut(-600)).toBe(0);expect(boundedCubicOut(100)).toBe(1);expect(boundedCubicOut(NaN)).toBe(1);
  const h=harness();startBoundedMotion(NaN,1,185,h.update,h.env);expect(h.values).toEqual([1]);
  const extreme=harness();startBoundedMotion(-Number.MAX_VALUE,Number.MAX_VALUE,185,extreme.update,extreme.env);extreme.frameAt(0);expect(extreme.values.at(-1)).toBe(Number.MAX_VALUE);expect(extreme.values.every(Number.isFinite)).toBe(true);
 });
});
