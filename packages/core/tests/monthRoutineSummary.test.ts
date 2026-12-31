import {describe,it,expect} from 'vitest';
import {parseMonthRoutineSummary,monthPlanDays,type HomeTaskItem} from '../src';
const owner='owner-A',today='2026-12-23',zone='Asia/Karachi',day=(n:number)=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const make=()=>({owner_id:owner,today,zone,start_day:day(7),end_day:day(29),days:Array.from({length:23},(_,i)=>({day:day(i+7),planned:i===3?2:0,saved:i===3?1:0,exceptions:i===3?1:0,unresolved:i===3?1:0}))});
describe('exact bounded month routine response',()=>{
 it('accepts all 23 sorted dates with separate counts and no double near count',()=>{
  const source=make(),parsed=parseMonthRoutineSummary(source,owner,today,zone)!;
  expect(parsed).toEqual(source.days);
  const near:HomeTaskItem={id:'r',task_id:'r',title:'Near routine',kind:'routine',effort:1,important:false,occurrence_date:today,status:'done',xp_awarded:0,coins_awarded:0};
  const rows=monthPlanDays(today,zone,[near],[],[],[],parsed)!;
  expect(rows[0].tasks).toBe(1);expect(rows[0].routine).toBeUndefined();
  expect(rows[10]).toMatchObject({day:day(10),tasks:0,routine:{planned:2,saved:1,exceptions:1,unresolved:1}});
  expect(rows[11].routine).toMatchObject({planned:0,saved:0,unresolved:0});
  expect(monthPlanDays(today,zone,[near],null,[],[],parsed)?.[10]).toMatchObject({tasks:null,routine:{planned:2,saved:1}});
  expect(monthPlanDays(today,zone,[near],[],[],[],null)?.[10]).toMatchObject({tasks:0,routine:null});
 });
 it('rejects wrong account, profile calendar and partial, duplicated or shifted dates',()=>{
  for(const bad of [{...make(),owner_id:'other'},{...make(),today:day(1)},{...make(),zone:'UTC'},{...make(),start_day:day(6)},{...make(),end_day:day(30)},{...make(),days:make().days.slice(1)},{...make(),days:[make().days[1],...make().days.slice(1)]},{...make(),days:make().days.reverse()}])expect(parseMonthRoutineSummary(bad,owner,today,zone)).toBeNull();
  expect(parseMonthRoutineSummary(make(),owner,'2026-02-30',zone)).toBeNull();
  expect(parseMonthRoutineSummary(make(),owner,today,'bad-zone')).toBeNull();
 });
 it('rejects non-integer, negative, unsafe, contradictory, or unexpected detail payloads',()=>{
  for(const bad of [{planned:-1},{saved:0.5},{exceptions:3},{unresolved:Infinity},{planned:Number.MAX_SAFE_INTEGER+1},{planned:'1'},{title:'unexpected private record'}]){
   const s=make();Object.assign(s.days[3],bad);expect(parseMonthRoutineSummary(s,owner,today,zone)).toBeNull();
  }
 });
});
