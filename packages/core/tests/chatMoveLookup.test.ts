import {describe,it,expect} from 'vitest';
import {parseChatMoveLookup,resolveChatMoveDestination,sameChatMoveSource} from '../src/planner/chatMoveLookup';
const day='2026-12-24',zone='Asia/Karachi',owner='owner',id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const source={id:id(1),task_id:id(2),day:'2027-04-01',title:'Read   notes',effort:2,important:false,minutes:20,status:'pending' as const,clock:null,task_clock:null,at:null,override:false};
const result={owner_id:owner,today:day,zone,title:'read notes',outcome:'review',sources:[source]};
describe('exact chat move lookup',()=>{
 it('supports far dates without guessing',()=>{
  expect(resolveChatMoveDestination({title:'notes',day:'2027-04-01',time:'15:00'},day)).toEqual({day:'2027-04-01',time:'15:00'});
  expect(resolveChatMoveDestination({title:'notes',day:'2028-01-01'},day)).toBeNull();
  expect(resolveChatMoveDestination({title:'notes',day:'Thursday'},day)).toBeNull();
  expect(resolveChatMoveDestination({title:'notes',time:'3'},day)).toBeNull();
 });
 it('checks owner, title, source and bound without treating partial results as unique',()=>{
  const parse=(r:unknown)=>parseChatMoveLookup(r,owner,day,zone,'read notes');
  expect(parse(result)?.sources).toEqual([source]);expect(parse({...result,owner_id:'other'})).toBeNull();
  expect(parse({...result,sources:[{...source,title:'Read note'}]})).toBeNull();
  expect(parse({...result,sources:[source,source]})).toBeNull();
  expect(parse({...result,outcome:'too_many',sources:[]})).toEqual({outcome:'too_many',sources:[]});
  expect(parse({...result,outcome:'too_many'})).toBeNull();
  expect(sameChatMoveSource(source,{...source,minutes:25})).toBe(false);
 });
});
