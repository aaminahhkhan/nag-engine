import {describe,it,expect} from 'vitest';
import {parseAgendaPlanSnapshot,previewAgendaBatch,sameAgendaBatchRows,decodeAgendaBatchRequest,parseAgendaBatchResult,type AgendaPlanSource,type AgendaBatchRequest} from '../src/planner/agendaBatchSchedule';
import {accountKeysForDeletion} from '../src/planner/accountLocalStorage';
import {archiveDeviceKeys} from '../src/planner/accountArchive';
const owner='00000000-0000-4000-8000-000000000801',other='00000000-0000-4000-8000-000000000802',today='2026-12-24',day='2026-12-25',zone='Asia/Karachi';
const now=new Date(today+'T10:00:00+05:00');
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const at=(d:string,t:string)=>new Date(d+'T'+t+':00+05:00').toISOString();
const row=(n:number,patch:Partial<AgendaPlanSource>={}):AgendaPlanSource=>({id:id(n),task_id:id(n+100),title:'Task '+n,day,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false,...patch});
const snap=(rows:AgendaPlanSource[])=>parseAgendaPlanSnapshot({owner_id:owner,today,day,zone,at:now.toISOString(),rows},owner,today,day,zone)!;
describe('reviewable several-task schedule',()=>{
 it('selects important tasks, respects a fixed routine, rest, and private local commitments, no hidden moves',()=>{
  const fixed=row(5,{kind:'routine',clock:'10:00',at:at(day,'10:00'),minutes:45,title:'Class'});
  const source=snap([row(1,{important:true}),row(2),row(3,{locked:true}),row(4,{minutes:null}),fixed]);
  const local=[{id:'protected:rest',title:'Private rest',domain:'rest' as const,starts_at:at(day,'11:15'),ends_at:at(day,'12:00')}];
  const preview=previewAgendaBatch(source,now,{start:'09:00',end:'13:00',rest:15},local);
  if('error'in preview)throw Error(preview.error);
  expect(preview.plan.rows.map(r=>[r.title,r.time])).toEqual([['Task 1','09:15'],['Task 2','12:10']]);
  expect(preview.notScheduled).toBe(2);expect(preview.needsDetails).toContain('Task 4');
  expect(preview.fixed.map(r=>r.title)).toEqual(['Class','Private rest']);
  expect(source.rows[0].at).toBeNull();
  expect(JSON.stringify(preview.plan)).not.toContain('Private rest');
  expect(sameAgendaBatchRows([preview.plan.rows[1]],preview.plan.rows)).toBe(true);
  expect(sameAgendaBatchRows([{...preview.plan.rows[1],title:'Edited'}],preview.plan.rows)).toBe(false);
 });
 it('keeps genuine pending overnight commitments, refuses unresolved clocks/durations and leaves rest if nothing fits',()=>{
  const carry=row(6,{day:today,clock:'23:45',at:at(today,'23:45'),minutes:120,title:'Late commitment'});
  const s=snap([row(1),carry]);
  const preview=previewAgendaBatch(s,now,{start:'00:15',end:'03:00',rest:0},[]);
  if('error'in preview)throw Error(preview.error);
  expect(preview.plan.rows[0].time).toBe('01:55');
  const unknown=previewAgendaBatch(snap([row(1),{...carry,minutes:null}]),now,{start:'00:15',end:'03:00',rest:0},[]);
  if('error'in unknown)throw Error(unknown.error);
  expect(unknown.plan.rows).toEqual([]);expect(unknown.needsDetails).toEqual(['Late commitment']);
  const missing=previewAgendaBatch(snap([row(1),{...carry,at:null}]),now,{start:'00:15',end:'03:00',rest:0},[]);
  if('error'in missing)throw Error(missing.error);
  expect(missing.plan.rows).toHaveLength(0);
 });
 it('limits one review to eight without a daily task count cap and does not mutate candidates',()=>{
  const source=snap(Array.from({length:30},(_,i)=>row(i+1,{minutes:5})));
  const preview=previewAgendaBatch(source,now,{start:'06:00',end:'20:00',rest:0},[]);
  if('error'in preview)throw Error(preview.error);
  expect(preview.plan.rows).toHaveLength(8);expect(preview.notScheduled).toBe(22);
  expect(source.rows.every(r=>r.at===null)).toBe(true);
 });
 it('keeps a gap on both sides even if a high-priority task was fitted later first',()=>{
  const fixed=row(5,{clock:'09:20',at:at(day,'09:20'),minutes:20});
  const source=snap([row(1,{minutes:30,important:true}),row(2,{minutes:20}),fixed]);
  const preview=previewAgendaBatch(source,now,{start:'08:55',end:'11:00',rest:0},[]);
  if('error'in preview)throw Error(preview.error);
  expect(preview.plan.rows.map(r=>r.time)).toEqual(['09:50','10:30']);
  const short=previewAgendaBatch(snap([row(1,{minutes:20}),fixed]),now,{start:'08:55',end:'09:20',rest:0},[]);
  if('error'in short)throw Error(short.error);
  expect(short.plan.rows).toHaveLength(0);
 });
 it('refuses stale day, invalid clocks, wrong owner and malformed or duplicated identities',()=>{
  expect(previewAgendaBatch(snap([row(1)]),new Date(day+'T07:00:00+05:00'),{start:'09:00',end:'10:00',rest:0},[])).toHaveProperty('error');
  expect(previewAgendaBatch(snap([row(1)]),now,{start:'09:00',end:'09:15',rest:15},[])).toHaveProperty('error');
  const base={owner_id:owner,today,day,zone,at:now.toISOString(),rows:[row(1)]};
  expect(parseAgendaPlanSnapshot(base,other,today,day,zone)).toBeNull();
  expect(parseAgendaPlanSnapshot({...base,rows:[row(1),row(1)]},owner,today,day,zone)).toBeNull();
  expect(parseAgendaPlanSnapshot({...base,rows:[row(1,{day:today})]},owner,today,day,zone)).toBeNull();
  expect(parseAgendaPlanSnapshot({...base,rows:[row(1,{at:at(today,'10:00')})]},owner,today,day,zone)).toBeNull();
 });
 it('checks exact receipt across JSON key order and rejects altered rows or another account',()=>{
  const preview=previewAgendaBatch(snap([row(1),row(2)]),now,{start:'10:00',end:'12:00',rest:0},[]);
  if('error'in preview)throw Error(preview.error);
  const req:AgendaBatchRequest={version:1,owner,id:id(888),zone,today,plan:preview.plan};
  expect(decodeAgendaBatchRequest(JSON.stringify(req),owner)).toEqual(req);
  expect(()=>decodeAgendaBatchRequest(JSON.stringify(req),other)).toThrow();
  const result={owner_id:owner,request_id:req.id,outcome:'saved',review:{today,plan:req.plan,zone},rows:req.plan.rows.map(r=>({id:r.id,task_id:r.task_id,at:r.at,end_at:r.end_at}))};
  expect(parseAgendaBatchResult(result,req)).toBe('saved');
  expect(parseAgendaBatchResult({...result,owner_id:other},req)).toBeNull();
  expect(parseAgendaBatchResult({...result,rows:result.rows.slice(1)},req)).toBeNull();
  expect(parseAgendaBatchResult({...result,rows:result.rows.map(r=>({...r,at:r.end_at}))},req)).toBeNull();
  expect(parseAgendaBatchResult({owner_id:owner,request_id:req.id,outcome:'none'},req)).toBe('none');
  const keys=[`@lifequest/agenda-schedule-retry/v1/${owner}`,`@lifequest/agenda-schedule-retry/v1/${other}`];
  expect(accountKeysForDeletion(owner,keys)).toEqual([keys[0]]);expect(archiveDeviceKeys(owner,'device-plans',keys)).toEqual([]);
 });
});

import {parseMultiAgendaPlanSnapshot,decodeMultiAgendaBatchRequest,parseMultiAgendaBatchResult,decodeAgendaScheduleRequest,agendaSchedulePlans,parseAgendaScheduleResult,type MultiAgendaBatchRequest} from '../src/planner/agendaBatchSchedule';
it('requires exact ordered multi-day snapshots and confirms every selected child receipt',()=>{
 const later='2026-12-27',source1=snap([row(1)]),source2={...source1,day:later,rows:[row(2,{day:later})]};
 const snapshot={owner_id:owner,today,zone,at:now.toISOString(),snapshots:[source1,source2]};
 expect(parseMultiAgendaPlanSnapshot(snapshot,owner,today,[day,later],zone)).toEqual([source1,source2]);
 for(const bad of [{...snapshot,owner_id:other},{...snapshot,snapshots:[source2,source1]},{...snapshot,snapshots:[source1,{...source2,at:new Date(now.getTime()+1000).toISOString()}]},{...snapshot,snapshots:[source1]}])
  expect(parseMultiAgendaPlanSnapshot(bad,owner,today,[day,later],zone)).toBeNull();
 expect(parseMultiAgendaPlanSnapshot(snapshot,owner,today,[day,day],zone)).toBeNull();
 const p1=previewAgendaBatch(source1,now,{start:'09:00',end:'11:00',rest:10},[]),p2=previewAgendaBatch(source2,now,{start:'14:00',end:'16:00',rest:0},[]);
 if('error'in p1||'error'in p2)throw Error('Expected two plans');
 const req:MultiAgendaBatchRequest={version:2,owner,id:id(900),zone,today,plans:[{request_id:id(901),plan:p1.plan},{request_id:id(902),plan:p2.plan}]};
 expect(decodeMultiAgendaBatchRequest(JSON.stringify(req),owner)).toEqual(req);
 for(const bad of [{...req,owner:other},{...req,plans:[...req.plans].reverse()},{...req,plans:[req.plans[0],{...req.plans[1],request_id:req.plans[0].request_id}]},{...req,plans:[req.plans[0],{...req.plans[1],request_id:req.id}]}])
  expect(()=>decodeMultiAgendaBatchRequest(JSON.stringify(bad),owner)).toThrow();
 const results=req.plans.map(c=>({owner_id:owner,request_id:c.request_id,outcome:'saved',review:{zone,today,plan:c.plan},rows:c.plan.rows.map(r=>({id:r.id,task_id:r.task_id,at:r.at,end_at:r.end_at}))}));
 const receipt={owner_id:owner,request_id:req.id,outcome:'saved',review:{zone,today,plans:req.plans},results};
 expect(parseMultiAgendaBatchResult(receipt,req)).toBe('saved');
 expect(decodeAgendaScheduleRequest(JSON.stringify(req),owner)).toEqual(req);
 expect(agendaSchedulePlans(req)).toEqual([p1.plan,p2.plan]);
 expect(parseAgendaScheduleResult(receipt,req)).toBe('saved');
 const single:AgendaBatchRequest={version:1,owner,id:req.plans[0].request_id,zone,today,plan:p1.plan};
 expect(decodeAgendaScheduleRequest(JSON.stringify(single),owner)).toEqual(single);
 expect(agendaSchedulePlans(single)).toEqual([p1.plan]);
 expect(parseAgendaScheduleResult(results[0],single)).toBe('saved');
 expect(()=>decodeAgendaScheduleRequest(JSON.stringify({...req,version:3}),owner)).toThrow();
 for(const bad of [{...receipt,owner_id:other},{...receipt,results:results.slice(0,1)},{...receipt,results:[results[1],results[0]]},{...receipt,results:[results[0],{...results[1],rows:[]}]},{...receipt,review:{...receipt.review,zone:'UTC'}}])expect(parseMultiAgendaBatchResult(bad,req)).toBeNull();
});

import {previewMultiAgendaBatch} from '../src/planner/agendaBatchSchedule';
it('keeps separately authored day windows and refuses stale or repeated source dates before a grouped review',()=>{
 const later='2026-12-27',first=snap([row(1)]),second={...first,day:later,rows:[row(2,{day:later})]};
 const windows=[{day,start:'09:00',end:'12:00',rest:15},{day:later,start:'14:00',end:'17:00',rest:20}];
 const blocks=[{id:'private:break',title:'Private break',domain:'rest' as const,starts_at:at(later,'14:10'),ends_at:at(later,'14:50')}];
 const preview=previewMultiAgendaBatch([first,second],now,windows,blocks);
 if(!Array.isArray(preview))throw Error(preview.error);
 expect(preview.map(p=>[p.plan.day,p.plan.rows[0].time])).toEqual([[day,'09:15'],[later,'15:00']]);
 expect(JSON.stringify(preview.map(p=>p.plan))).not.toContain('Private break');
 expect(previewMultiAgendaBatch([first,second],now,[windows[1],windows[0]],blocks)).toHaveProperty('error');
 expect(previewMultiAgendaBatch([first,{...second,rows:[row(1,{day:later})]}],now,windows,blocks)).toHaveProperty('error');
 expect(previewMultiAgendaBatch([first,{...second,rows:[row(2,{day:later,task_id:first.rows[0].task_id})]}],now,windows,blocks)).toHaveProperty('error');
 expect(previewMultiAgendaBatch([first,second],now,[windows[0],{...windows[1],end:'14:01'}],blocks)).toMatchObject({day:later,error:expect.any(String)});
});
