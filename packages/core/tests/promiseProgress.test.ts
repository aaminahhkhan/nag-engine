import {describe,expect,it} from 'vitest';
import {promiseChatIntent} from '../src/promises/promiseChat';
import {parsePromiseProgressMatches,promiseWeek,dailyPromiseHistory} from '../src/promises/promiseProgress';
import type {PromiseHistoryRow,VowCorrection} from '../src/promises/promiseHistory';
const day='2026-12-23',zone='Asia/Karachi',starts='2026-12-01T00:00:00Z';
const shift=(offset:number)=>new Date(Date.parse(day+'T00:00:00Z')-offset*86400000).toISOString().slice(0,10);
const rec=(n:number,result:'kept'|'broken'='kept'):PromiseHistoryRow=>({id:'r'+n,day:shift(n),result,trustDelta:result==='kept'?1:0});
const rows=Array.from({length:7},(_,i)=>rec(i+1));
describe('exact saved promise progress',()=>{
 it('recognizes explicit named progress only and preserves quoted wording',()=>{
  expect(promiseChatIntent('Show promise progress: Read 20 minutes')).toEqual({kind:'progress',title:'Read 20 minutes'});
  expect(promiseChatIntent('How is my promise "Keep it." going?')).toEqual({kind:'progress',title:'Keep it.'});
  expect(promiseChatIntent('Show promise progress:')).toEqual({kind:'clarify'});
  expect(promiseChatIntent('I promise to read 20 minutes')).toMatchObject({kind:'draft'});
  expect(promiseChatIntent('What did I promise?')).toEqual({kind:'recap'});
 });
 it('only reads exact matching owner/author and rejects ambiguous result data',()=>{
  const item={id:'p',user_id:'a',text:'Read',status:'active',check_type:'vow',params:{},starts_at:starts,ends_at:null};
  expect(parsePromiseProgressMatches([item,{...item,id:'q',status:'ended',ends_at:'2026-12-15T00:00:00Z'}],'a','Read')).toMatchObject({rows:[{id:'p',daily:true,status:'active'},{id:'q',daily:true,status:'ended'}],more:false});
  expect(parsePromiseProgressMatches([{...item,user_id:'b'}],'a','Read')).toBeNull();
  expect(parsePromiseProgressMatches([{...item,text:'read'}],'a','Read')).toBeNull();
  expect(parsePromiseProgressMatches([item,item],'a','Read')).toBeNull();
  expect(parsePromiseProgressMatches(Array.from({length:9},(_,i)=>({...item,id:'p'+i})),'a','Read')?.more).toBe(true);
  expect(dailyPromiseHistory('task_linked',{task_goal:'weekly'})).toBe(false);
  expect(dailyPromiseHistory('proof',{})).toBe(false);
  expect(dailyPromiseHistory('vow',{})).toBe(true);
 });
 it('counts precisely the latest seven calendar dates, only true saved kept results earn the visual milestone',()=>{
  expect(promiseWeek(rows,[],[],day,zone,starts)).toMatchObject({kept:7,broken:0,unknown:0,sevenKept:true});
  const gap=promiseWeek(rows.filter(r=>r.id!=='r3'),[],[],day,zone,starts);
  expect(gap).toMatchObject({kept:6,unknown:1,broken:0,sevenKept:false});
  expect(gap?.days.find(d=>d.day===shift(3))?.state).toBe('no-record');
  const todayRow=promiseWeek([rec(0),...rows],[],[],day,zone,starts);
  expect(todayRow?.days.at(-1)?.day).toBe(day);
  expect(promiseWeek([rec(-1),...rows],[],[],day,zone,starts)).toBeNull();
  expect(promiseWeek([rows[0],rows[0]],[],[],day,zone,starts)).toBeNull();
 });
 it('distinguishes past correction, before-start days and no result from a true saved broken result',()=>{
  const first=rec(0),correction:VowCorrection={id:'fix',resultId:first.id,day:first.day,result:'broken',trustDelta:-1,originalResult:'kept',originalTrustDelta:1};
  expect(promiseWeek([first,rec(1,'broken'),rec(3)], [correction],[],day,zone,starts)).toMatchObject({kept:1,broken:1,corrected:1,unknown:4,sevenKept:false});
  expect(promiseWeek([first],[],[],day,zone,day+'T00:00Z')?.days.filter(d=>d.state==='before')).toHaveLength(6);
  expect(promiseWeek([first],[{...correction,day:shift(1)}],[],day,zone,starts)).toBeNull();
 });
});
