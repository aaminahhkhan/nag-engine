import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {studySlotDay} from './studySlots';
import {validProjectDate} from './projects';
import {proposeLifeDay,type LifeItem,type LifeSlot} from './lifeDay';
import type {NamedStudyBlock} from './taskMove';
const MINUTE=60000;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const timestamp=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const clock=(v:unknown):v is string=>typeof v==='string'&&validReminderTime(v);
const dayBefore=(v:string)=>new Date(Date.parse(v+'T00:00:00Z')-86400000).toISOString().slice(0,10);
export type AgendaPlanSource={id:string;task_id:string;title:string;day:string;clock:string|null;at:string|null;minutes:number|null;kind:'one_off'|'routine';important:boolean;locked:boolean;virtual:boolean};
export type AgendaPlanSnapshot={owner_id:string;today:string;day:string;zone:string;at:string;rows:AgendaPlanSource[]};
export type AgendaBatchRow={id:string;task_id:string;title:string;minutes:number;time:string;at:string;end_at:string};
export type AgendaBatchPlan={day:string;start:string;end:string;rest:number;rows:AgendaBatchRow[]};
export type AgendaBatchRequest={version:1;owner:string;id:string;zone:string;today:string;plan:AgendaBatchPlan};
export type AgendaPlanPreview={plan:AgendaBatchPlan;fixed:LifeSlot[];notScheduled:number;needsDetails:string[];overlaps:string[][]};
export function parseAgendaPlanSnapshot(value:unknown,owner:string,today:string,day:string,zone:string):AgendaPlanSnapshot|null{
 if(!value||typeof value!=='object'||!uuid(owner)||!validProjectDate(today)||!validProjectDate(day)||day<today||day>(studySlotDay(today,6)??'')||!zone)return null;
 const v=value as Record<string,unknown>;
 if(v.owner_id!==owner||v.today!==today||v.day!==day||v.zone!==zone||!timestamp(v.at)||profileDayKey(new Date(v.at),zone)!==today||!Array.isArray(v.rows)||v.rows.length>2000)return null;
 const seen=new Set<string>(),rows:AgendaPlanSource[]=[];
 for(const item of v.rows){
  if(!item||typeof item!=='object')return null;
  const r=item as Record<string,unknown>;
  if(!uuid(r.task_id)||typeof r.id!=='string'||seen.has(r.id)||(r.day!==day&&r.day!==dayBefore(day))||typeof r.title!=='string'||!r.title.trim()||r.title.length>1000||
   !['one_off','routine'].includes(String(r.kind))||typeof r.important!=='boolean'||typeof r.locked!=='boolean'||typeof r.virtual!=='boolean'||
   (r.clock!==null&&!clock(r.clock))||(r.at!==null&&!timestamp(r.at))||(r.minutes!==null&&!integer(r.minutes,1,2147483647)))return null;
  if(r.virtual?(r.kind!=='routine'||r.id!==`routine:${r.task_id}:${r.day}`||r.clock===null):!uuid(r.id))return null;
  if(r.day!==day&&r.clock===null&&r.at===null)return null;
  if(r.at!==null&&profileDayKey(new Date(r.at as string),zone)!==r.day)return null;
  seen.add(r.id);rows.push(r as unknown as AgendaPlanSource);
 }
 return {owner_id:owner,today,day,zone,at:v.at,rows};
}
export function previewAgendaBatch(snapshot:AgendaPlanSnapshot,now:Date,window:{start:string;end:string;rest:number},blocks:readonly NamedStudyBlock[]):AgendaPlanPreview|{error:string}{
 const {day,zone,today}=snapshot;
 if(profileDayKey(now,zone)!==today||!clock(window.start)||!clock(window.end)||!integer(window.rest,0,120))return {error:'Choose a valid time window on your current profile calendar.'};
 const start=uniqueWallTimeDate(day,window.start,zone),end=uniqueWallTimeDate(day,window.end,zone);
 const minutes=(c:string)=>Number(c.slice(0,2))*60+Number(c.slice(3));
 if(!start||!end||start.getTime()<Math.max(now.getTime(),Date.parse(snapshot.at))+MINUTE||end<=start||end.getTime()-start.getTime()!==(minutes(window.end)-minutes(window.start))*MINUTE||start.getTime()+window.rest*MINUTE>=end.getTime())
  return {error:'Choose a future start and later end on this day, with room for your rest and without a clock change.'};
 let limit=end.getTime();
 const needsDetails:string[]=[],items:LifeItem[]=[],eligible:AgendaPlanSource[]=[];
 let untouched=0;
 const addFixed=(id:string,title:string,at:number,until:number,domain:LifeItem['domain']='personal')=>{
  if(!Number.isFinite(at)||!Number.isFinite(until)||until<=at)return false;
  // If a historical instant includes seconds, conservatively round the busy
  // interval outwards so new agenda assignments remain exact whole minutes.
  const lo=Math.floor(at/MINUTE)*MINUTE,hi=Math.ceil(until/MINUTE)*MINUTE;
  if(hi+10*MINUTE<=start.getTime()||lo-10*MINUTE>=end.getTime())return true;
  items.push({id,title,domain,priority:5,flexibility:'fixed',startAt:new Date(lo).toISOString(),durationMinutes:(hi-lo)/MINUTE});return true;
 };
 for(const row of snapshot.rows){
  const timed=row.at!==null||row.clock!==null;
  if(timed){
   const at=row.at===null?NaN:Date.parse(row.at);
   if(Number.isFinite(at)&&at-10*MINUTE>=end.getTime())continue;
   if(!Number.isFinite(at)||row.minutes===null||row.minutes>1440){
    needsDetails.push(row.title);
    limit=Math.min(limit,Number.isFinite(at)?Math.max(start.getTime(),at-10*MINUTE):start.getTime());
   }else if(!addFixed(row.id,row.title,at,at+row.minutes*MINUTE))return {error:'An existing commitment could not be read.'};
  }else if(row.day===day){
   if(row.kind!=='one_off'||row.locked||row.title.length>120||row.minutes===null||row.minutes>1440){untouched++;if(row.minutes===null||row.minutes>1440)needsDetails.push(row.title);continue;}
   eligible.push(row);items.push({id:row.id,title:row.title,domain:'personal',priority:row.important?5:3,flexibility:'flexible',durationMinutes:row.minutes});
  }
 }
 for(const block of blocks)if(!addFixed(block.id,block.title,Date.parse(block.starts_at),Date.parse(block.ends_at),block.domain??'study'))return {error:'A private commitment could not be verified.'};
 if(new Set(items.map(i=>i.id)).size!==items.length)return {error:'The commitment snapshot contains duplicate identities.'};
 const plan=proposeLifeDay(items,start.toISOString(),end.toISOString(),10,{fitNotBefore:new Date(start.getTime()+window.rest*MINUTE).toISOString(),fitNotAfter:new Date(limit).toISOString(),bufferBeforeBusy:true});
 const source=new Map(eligible.map(r=>[r.id,r]));const all:AgendaBatchRow[]=[];
 for(const slot of plan.slots.filter(x=>!x.fixed)){
  const row=source.get(slot.id);if(!row||row.minutes===null)continue;
  const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const time=formatter.format(new Date(slot.startAt));
  if(profileDayKey(new Date(slot.startAt),zone)!==day||profileDayKey(new Date(slot.endAt),zone)!==day||uniqueWallTimeDate(day,time,zone)?.getTime()!==Date.parse(slot.startAt))continue;
  all.push({id:row.id,task_id:row.task_id,title:row.title,minutes:row.minutes,time,at:slot.startAt,end_at:slot.endAt});
 }
 const rows=all.slice(0,8),titles=new Map(items.map(i=>[i.id,i.title]));
 return {plan:{day,start:window.start,end:window.end,rest:window.rest,rows},fixed:plan.slots.filter(s=>s.fixed),notScheduled:eligible.length+untouched-rows.length,
  needsDetails,overlaps:plan.conflictDetails.flatMap(d=>d.kind==='overlap'?[d.ids.map(id=>titles.get(id)??'Commitment')]:[])};
}
const stable=(v:unknown):string=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable((v as Record<string,unknown>)[k])).join(',')+'}';
export function sameAgendaBatchRows(reviewed:readonly AgendaBatchRow[],fresh:readonly AgendaBatchRow[]):boolean{
 return reviewed.length>0&&new Set(reviewed.map(r=>r.id)).size===reviewed.length&&reviewed.every(r=>fresh.some(f=>stable(f)===stable(r)));
}
export function decodeAgendaBatchRequest(raw:string|null,owner:string):AgendaBatchRequest|null{
 if(raw===null)return null;
 const req=JSON.parse(raw) as AgendaBatchRequest;
 if(!req||req.version!==1||req.owner!==owner||!uuid(req.owner)||!uuid(req.id)||typeof req.zone!=='string'||!req.zone||!validProjectDate(req.today)||!req.plan||
  !validProjectDate(req.plan.day)||req.plan.day<req.today||req.plan.day>(studySlotDay(req.today,6)??'')||!clock(req.plan.start)||!clock(req.plan.end)||!integer(req.plan.rest,0,120)||
  !Array.isArray(req.plan.rows)||req.plan.rows.length<1||req.plan.rows.length>8)throw Error('Invalid schedule recovery record');
 const seen=new Set<string>();
 for(const row of req.plan.rows){
  if(!row||!uuid(row.id)||!uuid(row.task_id)||seen.has(row.id)||typeof row.title!=='string'||!row.title.trim()||row.title.length>120||!integer(row.minutes,1,1440)||!clock(row.time)||!timestamp(row.at)||!timestamp(row.end_at)||
   Date.parse(row.end_at)-Date.parse(row.at)!==row.minutes*MINUTE||profileDayKey(new Date(row.at),req.zone)!==req.plan.day||profileDayKey(new Date(row.end_at),req.zone)!==req.plan.day||uniqueWallTimeDate(req.plan.day,row.time,req.zone)?.getTime()!==Date.parse(row.at))throw Error('Invalid schedule recovery rows');
  seen.add(row.id);
 }
 return req;
}
export function parseAgendaBatchResult(raw:unknown,request:AgendaBatchRequest):'saved'|'none'|'changed'|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==request.owner||v.request_id!==request.id)return null;
 if(v.outcome==='none'||v.outcome==='changed')return v.outcome;
 if(v.outcome!=='saved'||stable(v.review)!==stable({zone:request.zone,today:request.today,plan:request.plan})||!Array.isArray(v.rows)||v.rows.length!==request.plan.rows.length)return null;
 const seen=new Set<string>();
 for(const row of v.rows){
  if(!row||typeof row!=='object'||seen.has(row.id)||!timestamp(row.at)||!timestamp(row.end_at))return null;
  const expected=request.plan.rows.find(r=>r.id===row.id);
  if(!expected||row.task_id!==expected.task_id||Date.parse(row.at)!==Date.parse(expected.at)||Date.parse(row.end_at)!==Date.parse(expected.end_at))return null;
  seen.add(row.id);
 }
 return 'saved';
}

/** Ordered exact snapshots and durable parent receipt for a reviewed multi-date plan.
 * Every child uses the existing single-date parser and transaction validator. */
export type MultiAgendaBatchRequest={version:2;owner:string;id:string;zone:string;today:string;plans:{request_id:string;plan:AgendaBatchPlan}[]};
export function parseMultiAgendaPlanSnapshot(raw:unknown,owner:string,today:string,dates:readonly string[],zone:string):AgendaPlanSnapshot[]|null{
 if(!raw||typeof raw!=='object'||dates.length<2||dates.length>7||dates.some((d,i)=>!validProjectDate(d)||i>0&&dates[i-1]>=d))return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==owner||v.today!==today||v.zone!==zone||!timestamp(v.at)||!Array.isArray(v.snapshots)||v.snapshots.length!==dates.length)return null;
 const rows:AgendaPlanSnapshot[]=[];
 for(let i=0;i<dates.length;i++){
  const item=parseAgendaPlanSnapshot(v.snapshots[i],owner,today,dates[i],zone);
  if(!item||item.at!==v.at)return null;
  rows.push(item);
 }
 return rows;
}
export function decodeMultiAgendaBatchRequest(raw:string|null,owner:string):MultiAgendaBatchRequest|null{
 if(raw===null)return null;
 const req=JSON.parse(raw) as MultiAgendaBatchRequest;
 if(!req||req.version!==2||req.owner!==owner||!uuid(owner)||!uuid(req.id)||!validProjectDate(req.today)||typeof req.zone!=='string'||!req.zone||!Array.isArray(req.plans)||req.plans.length<2||req.plans.length>7)throw Error('Invalid multi-day schedule recovery record');
 const requests=new Set([req.id]),rows=new Set<string>(),tasks=new Set<string>();let previous='';
 for(const item of req.plans){
  if(!item||!uuid(item.request_id)||requests.has(item.request_id)||!item.plan||item.plan.day<=previous)throw Error('Invalid multi-day schedule recovery dates');
  const child=decodeAgendaBatchRequest(JSON.stringify({version:1,owner:req.owner,id:item.request_id,zone:req.zone,today:req.today,plan:item.plan}),owner);
  if(!child)throw Error('Invalid multi-day schedule recovery rows');
  for(const r of child.plan.rows){if(rows.has(r.id)||tasks.has(r.task_id))throw Error('Invalid multi-day schedule recovery rows');rows.add(r.id);tasks.add(r.task_id);}
  requests.add(item.request_id);previous=item.plan.day;
 }
 return req;
}
export function parseMultiAgendaBatchResult(raw:unknown,request:MultiAgendaBatchRequest):'saved'|'none'|'changed'|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==request.owner||v.request_id!==request.id)return null;
 if(v.outcome==='none'||v.outcome==='changed')return v.outcome;
 if(v.outcome!=='saved'||stable(v.review)!==stable({zone:request.zone,today:request.today,plans:request.plans})||
  !Array.isArray(v.results)||v.results.length!==request.plans.length)return null;
 for(let i=0;i<request.plans.length;i++){
  const child=request.plans[i];
  if(parseAgendaBatchResult(v.results[i],{version:1,owner:request.owner,id:child.request_id,zone:request.zone,today:request.today,plan:child.plan})!=='saved')return null;
 }
 return 'saved';
}

export type AgendaDateWindow={day:string;start:string;end:string;rest:number};
export function previewMultiAgendaBatch(snapshots:readonly AgendaPlanSnapshot[],now:Date,windows:readonly AgendaDateWindow[],blocks:readonly NamedStudyBlock[]):AgendaPlanPreview[]|{error:string;day?:string}{
 if(snapshots.length<2||snapshots.length>7||snapshots.length!==windows.length)return {error:'Choose two to seven explicit dates.'};
 const seen=new Set<string>(),tasks=new Set<string>(),previews:AgendaPlanPreview[]=[];
 for(let i=0;i<windows.length;i++){
  const w=windows[i],s=snapshots[i];
  if(w.day!==s.day||i>0&&w.day<=windows[i-1].day||s.owner_id!==snapshots[0].owner_id||s.zone!==snapshots[0].zone||s.today!==snapshots[0].today||s.at!==snapshots[0].at)return {error:'The selected dates or saved calendar changed.'};
  const preview=previewAgendaBatch(s,now,w,blocks);
  if('error'in preview)return {error:preview.error,day:w.day};
  for(const row of preview.plan.rows){if(seen.has(row.id)||tasks.has(row.task_id))return {error:'The same task appeared more than once. Refresh the saved calendar.'};seen.add(row.id);tasks.add(row.task_id);}
  previews.push(preview);
 }
 return previews;
}

/** Keep exactly one recovery pointer per owner for either review mode. */
export type AgendaScheduleRequest=AgendaBatchRequest|MultiAgendaBatchRequest;
export function agendaSchedulePlans(req:AgendaScheduleRequest):AgendaBatchPlan[]{
 return req.version===1?[req.plan]:req.plans.map(x=>x.plan);
}
export function decodeAgendaScheduleRequest(raw:string|null,owner:string):AgendaScheduleRequest|null{
 if(raw===null)return null;
 const value=JSON.parse(raw) as {version?:unknown}|null;
 if(value?.version===1)return decodeAgendaBatchRequest(raw,owner);
 if(value?.version===2)return decodeMultiAgendaBatchRequest(raw,owner);
 throw Error('Invalid schedule recovery record');
}
export function parseAgendaScheduleResult(raw:unknown,request:AgendaScheduleRequest):'saved'|'none'|'changed'|null{
 return request.version===1?parseAgendaBatchResult(raw,request):parseMultiAgendaBatchResult(raw,request);
}
