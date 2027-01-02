import {describe,expect,it} from 'vitest';
import {parseFocusRewardArchive,parseFocusRewardHistory,validateArchiveFocus} from '../src';
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',day=Date.parse('2026-12-23T11:00:00Z');
const make=(i:number)=>({id:'00000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),duration_minutes:15,starts_at:new Date(day-i*86400000).toISOString(),confirmed_at:null,closed_at:new Date(day-i*86400000+60000).toISOString(),status:'cancelled',xp_awarded:0,coins_awarded:0,technical_pointer:'private'});
const rows=Array.from({length:27},(_,i)=>make(i));
const parse=(value:unknown={owner_id:owner,rows})=>parseFocusRewardArchive(value,owner);
describe('complete saved focus reward archive',()=>{
 it('validates all 27 sessions not just latest 20 and returns only normalized fields',()=>{
  const full=parse()!;expect(full.hasMore).toBe(false);expect(full.rows.length).toBe(27);expect(full.rows[26].id).toBe(rows[26].id);expect(full.rows[0]).not.toHaveProperty('technical_pointer');
  expect(parseFocusRewardHistory({owner_id:owner,rows,has_more:false},owner)).toBeNull();
  expect(validateArchiveFocus({owner_id:owner,rows},owner)).toHaveLength(27);
 });
 it('rejects foreign wrappers and rows, duplicate cross-chunk identity, wrong order and partial flag',()=>{
  expect(parse({owner_id:other,rows})).toBeNull();
  expect(()=>validateArchiveFocus({owner_id:other,rows},owner)).toThrow('Cloud account changed. Nothing was prepared.');
  expect(parse({owner_id:owner,rows:[...rows.slice(0,25),{...rows[25],user_id:other},rows[26]]})).toBeNull();
  expect(parse({owner_id:owner,rows:[...rows.slice(0,20),{...rows[0],starts_at:rows[20].starts_at,closed_at:rows[20].closed_at}]})).toBeNull();
  expect(parse({owner_id:owner,rows:[...rows.slice(0,19),rows[20],rows[19]]})).toBeNull();
  expect(parse({owner_id:owner,rows,has_more:true})).toBeNull();
  expect(parseFocusRewardHistory({owner_id:owner,rows:[{...rows[0],user_id:other}],has_more:false},owner)).toBeNull();
 });
 it('applies exact microsecond and UUID tie order without conflating distinct starts',()=>{
  const a={...make(0),starts_at:'2026-12-23T11:00:00.000002Z',id:'00000000-0000-4000-8000-000000000010'};
  const b={...make(1),starts_at:'2026-12-23T11:00:00.000001Z',closed_at:a.closed_at,id:'00000000-0000-4000-8000-000000000011'};
  expect(parse({owner_id:owner,rows:[a,b]})?.rows).toHaveLength(2);
  expect(parse({owner_id:owner,rows:[b,a]})).toBeNull();
  const tied={...b,starts_at:a.starts_at};
  expect(parse({owner_id:owner,rows:[tied,a]})?.rows).toHaveLength(2);
  expect(parse({owner_id:owner,rows:[a,tied]})).toBeNull();
 });
 it('refuses malformed rewards and oversized archive, retains actual saved active without expiry',()=>{
  expect(parse({owner_id:owner,rows:[{...rows[0],xp_awarded:15}]})).toBeNull();
  expect(parse({owner_id:owner,rows:Array(5001).fill(rows[0])})).toBeNull();
  expect(()=>validateArchiveFocus({owner_id:owner,rows:Array(5001).fill(rows[0])},owner)).toThrow(/oversized snapshot/);
  const active={...rows[0],status:'active',closed_at:null};expect(parse({owner_id:owner,rows:[active]})?.rows[0].status).toBe('active');
  expect(parse({owner_id:owner,rows:[]})?.rows).toEqual([]);
 });
});
