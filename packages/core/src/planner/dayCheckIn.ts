import {isExplicitRestNow} from './chatRestIntent';
import {profileDayKey} from '../clock/profileDay';
import type { HomeTaskItem } from '../home/taskOrdering';
import { chooseFreeTimeActivity,type FreeTimeActivityChoice } from './freeTime';
import {agendaTimeline,type TimelineEntry} from './agendaTimeline';
import type {AgendaPlanSource} from './agendaBatchSchedule';
import {remainingReservedRest} from './restFollowUp';
import { nextLocalDayBoundary } from './agendaDayPreview';
import {activeStudyBlocks,type NamedStudyBlock} from './taskMove';
import type {ProjectCard} from './projects';
import {CHAT_DURATION_SOURCE,normalizeChatDuration} from './chatTimeWords';

const MINUTE = 60_000;
type Task = Pick<HomeTaskItem, 'id' | 'title' | 'status' | 'important' | 'duration_min' | 'scheduled_at'> & Partial<Pick<HomeTaskItem,'schedule_time'|'occurrence_date'|'task_id'|'kind'>>;
export type CheckInStage = 'tentative' | 'leaving' | 'home';

export function parseCheckInMinutes(value: string, maximum: number): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const minutes = Number(value);
  return minutes <= maximum ? minutes : null;
}

export function planDayCheckIn<T extends Task>(tasks: readonly T[], input: {
  timeZone?: string; studyBlocks?: readonly NamedStudyBlock[];cards?:readonly ProjectCard[];
  checkedInAt: Date; now: Date; travel: number; rest: number; window: number; exclude?: ReadonlySet<string>;
}) {
  const {checkedInAt, now, travel, rest, window, exclude, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, studyBlocks = [],cards=[]} = input;
  const began = checkedInAt.getTime(), current = now.getTime();
  if (!Number.isFinite(began) || !Number.isFinite(current) || current < began ||
      ![travel, rest, window].every(n => Number.isInteger(n) && n >= 0 && n <= 240)) {
    return {kind:'invalid' as const};
  }
  let midnight: number;
  try {
    midnight = nextLocalDayBoundary(checkedInAt, timeZone);
  } catch (error) {
    if (error instanceof RangeError) return {kind:'invalid' as const};
    throw error;
  }
  if (current >= midnight) return {kind:'expired' as const};
  const arrival = new Date(began + travel * MINUTE);
  const workStarts = began + (travel + rest) * MINUTE;
  const startsAt = new Date(Math.max(current, workStarts));
  const latest = Math.min(workStarts + window * MINUTE, midnight);
  if (startsAt.getTime() >= latest) return {kind:'no_window' as const, arrival, startsAt};
  const today=profileDayKey(now,timeZone);
  const dayTasks=tasks.filter(task=>!task.occurrence_date||task.occurrence_date===today);
  // Canonical dated snapshots can include a still-pending timed entry from
  // yesterday. It may occupy this morning, but can never be suggested as
  // today's flexible work. Unknown carryover clocks fail closed.
  const yesterday=today?new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10):null;
  const fixedTasks = [...dayTasks,...tasks.filter(task=>!!yesterday&&task.occurrence_date===yesterday&&(!task.scheduled_at||profileDayKey(task.scheduled_at,timeZone)===yesterday))].filter(task => task.status === 'pending' && (task.scheduled_at || task.schedule_time));
  const unknownTime = fixedTasks.find(task => !task.scheduled_at || !Number.isFinite(Date.parse(task.scheduled_at)));
  if (unknownTime) return {kind:'unknown_time' as const, task:unknownTime, arrival};
  const scheduled = [
    ...fixedTasks.map(task => {
      const start = Date.parse(task.scheduled_at!);
      const duration = task.duration_min ?? 0;
      const end = Number.isFinite(duration) && duration > 0 ? start + duration * MINUTE : Infinity;
      return {task, start, end};
    }),
    ...[...activeStudyBlocks(cards,checkedInAt,timeZone),...studyBlocks].flatMap(task => {
      const start = Date.parse(task.starts_at), end = Date.parse(task.ends_at);
      return Number.isFinite(start) && Number.isFinite(end) && end > start ? [{task, start, end}] : [];
    }),
  ].sort((a,b) => a.start - b.start);
  const conflict = scheduled.find(({start,end}) =>
    // Mention a commitment during travel/rest even if work would start later.
    (start >= Math.max(began, current) && start <= startsAt.getTime()) ||
    (start < current && end > current)
  );
  if (conflict) return {kind:'commitment' as const, task:conflict.task, arrival, startsAt};
  const next = scheduled.find(({start}) => start > startsAt.getTime() && start < latest);
  const endsAt = new Date(next?.start ?? latest);
  const choice = chooseFreeTimeActivity(dayTasks,cards,startsAt,endsAt,{excludedIds:exclude,timeZone});
  return {kind:'proposal' as const, arrival, startsAt, endsAt, next:next?.task, choice};
}

export type CheckInValues = {travel:string;rest:string;window:string};
export type CheckInFollowUp = {kind:'values';values:Partial<CheckInValues>}
  | {kind:'preview'|'rest'|'cancel'|'clarify'};

/** Parse only labeled estimates. Never invent which number means travel or rest. */
export function parseCheckInFollowUp(text:string,stage:CheckInStage):CheckInFollowUp|null {
 if(stage==='tentative')return null;
 const s=text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ')
   // Keep a composite duration intact when the rest of the sentence is split
   // into labeled travel/rest/free clauses. Never collapse an invalid value.
   .replace(/\b(\d{1,4}\s*hours?)\s+and\s+(\d{1,3}\s*(?:minutes?|mins?))\b/g,'$1 $2');
 if(/^(see what fits|what fits|show (me )?(a|the) plan|suggest a task|what can i do)$/.test(s))return {kind:'preview'};
 if(isExplicitRestNow(s))return {kind:'rest'};
 if(/^(cancel( check-in)?|keep my plan|not now|leave it open)$/.test(s))return {kind:'cancel'};
 const duration='(?:'+CHAT_DURATION_SOURCE+'|\\d{1,3})';
 if(new RegExp('^'+duration+'$').test(s))return {kind:'clarify'};
 const pattern=(before:string,after:string)=>[new RegExp('^'+before+'('+duration+')$'),new RegExp('^('+duration+')'+after+'$')];
 const parseEstimate=(raw:string):number|null=>{
   if(/^\d{1,3}$/.test(raw))return parseCheckInMinutes(raw,240);
   if(/^0{1,4}\s*(?:minutes?|mins?|hours?)$/.test(raw))return 0;
   const minutes=normalizeChatDuration(raw);
   return minutes!==null&&minutes<=240?minutes:null;
 };
 const rules:[keyof CheckInValues,RegExp[]][]=[
  ['travel',pattern('(?:travel|trip|getting home|(?:it )?takes?)\\s*(?:for\\s+|:\\s*)?', '\\s+(?:travel|to (?:get|go) home|home|for travel)')],
  ['rest',pattern('(?:rest|break|(?:i )?(?:need|want) (?:to rest|a break))\\s*(?:for\\s+|:\\s*)?', '\\s+(?:rest|break|to rest|for rest)')],
  ['window',pattern('(?:free(?: time)?|work(?: window)?)\\s*(?:for\\s+|:\\s*)?', '\\s+(?:free(?: time)?(?: after rest)?|to spare|for work|work)')],
 ];
 // Each clause must be understood independently; no partial silent changes.
 const parts=s.split(/\s*[,;]\s*|\s+(?:and|then)\s+/).map(c=>c.replace(/^(?:then\s+|and\s+)/,'').trim());
 const values:Partial<CheckInValues>={};
 for(let part of parts){
   // Common natural wrappers; keep actual field labels.
   part=part.replace(/^(?:i(?:'ll| will) |i am going to |i(?:'d| would) like to )/,'')
     .replace(/^(?:it(?:'ll| will) take(?: me)? )/,'')
     .replace(new RegExp('^(?:i )?(?:have|will have|need|want|(?:it )?takes?) (?='+duration+'\\s+(?:free|to spare|rest|break|to rest|to (?:get|go) home))'), '');
   let matched=false;
   for(const [field,patterns] of rules){
     if(stage==='home'&&field==='travel')continue;
     for(const p of patterns){
       const found=p.exec(part);
       if(!found)continue;
       const minutes=parseEstimate(found[1]);
       if(values[field]!==undefined||minutes===null)return {kind:'clarify'};
       values[field]=String(minutes);matched=true;break;
     }
     if(matched)break;
   }
   if(!matched)return Object.keys(values).length>0||/\d/.test(s)&&/\b(?:minutes?|mins?|travel|rest|free|home|break)\b/.test(s)?{kind:'clarify'}:null;
 }
 return Object.keys(values).length?{kind:'values',values}:null;
}


/** An after-rest suggestion is a transient, exact read-only review. It
 * records estimates, not actual travel, rest, attendance or a reservation. */
export type CheckInAdviceTarget =
  | {kind:'task';id:string;taskId:string;title:string;minutes:number;important:boolean}
  | {kind:'study';cardId:string;exam:string;deadline:string;session:Extract<FreeTimeActivityChoice,{kind:'study'}>['session']}
  | {kind:'learning';cardId:string;project:string;deadline:string;step:Extract<FreeTimeActivityChoice,{kind:'learning'}>['step']};
type EstimatedCheckInAdvice={mode?:'check-in';at:number;travel:number;rest:number;window:number;startsAt:number;endsAt:number;excluded:string[];target:CheckInAdviceTarget};
type DirectGapAdvice={mode:'direct-gap';at:number;restEndsAt:number;until:number;startsAt:number;endsAt:number;target:CheckInAdviceTarget};
type DirectTaskAdvice=DirectGapAdvice&{target:Extract<CheckInAdviceTarget,{kind:'task'}>};
export type CheckInAdvice=EstimatedCheckInAdvice|DirectGapAdvice;
export type CheckInAdviceSeed={owner:string;day:string;zone:string;advice:CheckInAdvice};
type CheckInPlan=ReturnType<typeof planDayCheckIn>;

function checkInAdviceTarget(choice:FreeTimeActivityChoice,tasks:readonly Task[]):CheckInAdviceTarget|null{
 if(choice.kind==='task'){
  const rows=tasks.filter(row=>row.id===choice.task.id);
  if(rows.length!==1)return null;
  const t=rows[0];if(!t.task_id||t.status!=='pending'||t.schedule_time||t.scheduled_at||!Number.isSafeInteger(t.duration_min)||t.duration_min!<1)return null;
  return {kind:'task',id:t.id,taskId:t.task_id,title:t.title,minutes:t.duration_min!,important:t.important};
 }
 if(choice.kind==='study')return {kind:'study',cardId:choice.cardId,exam:choice.exam,deadline:choice.deadline,session:{...choice.session}};
 if(choice.kind==='learning')return {kind:'learning',cardId:choice.cardId,project:choice.project,deadline:choice.deadline,step:{...choice.step,prerequisites:[...choice.step.prerequisites]}};
 return null;
}
export function makeCheckInAdvice(plan:CheckInPlan,tasks:readonly Task[],input:{at:number;travel:number;rest:number;window:number;excluded:ReadonlySet<string>}):CheckInAdvice|null{
 if(plan.kind!=='proposal')return null;
 const target=checkInAdviceTarget(plan.choice,tasks);
 return target?{at:input.at,travel:input.travel,rest:input.rest,window:input.window,startsAt:plan.startsAt.getTime(),endsAt:plan.endsAt.getTime(),excluded:[...input.excluded],target}:null;
}
// Direct free-time advice represents only a user-chosen gap. No fictional
// arrival, appointment or after-travel window is introduced.
export function makeDirectGapAdvice(choice:FreeTimeActivityChoice,tasks:readonly Task[],input:{at:number;until:number;restEndsAt:number;zone:string}):DirectGapAdvice|null{
 const {at,until,restEndsAt,zone}=input;
 if(![at,until,restEndsAt].every(Number.isFinite)||until<=at||until-at>240*MINUTE||restEndsAt>until)return null;
 let endsAt:number;try{endsAt=Math.min(until,nextLocalDayBoundary(new Date(at),zone));}catch{return null;}
 const target=checkInAdviceTarget(choice,tasks),startsAt=Math.max(at,restEndsAt);
 return target&&startsAt<endsAt?{mode:'direct-gap',at,until,restEndsAt,startsAt,endsAt,target}:null;
}
export function makeDirectTaskAdvice(choice:FreeTimeActivityChoice,tasks:readonly Task[],input:{at:number;until:number;restEndsAt:number;zone:string}):DirectTaskAdvice|null{
 const advice=makeDirectGapAdvice(choice,tasks,input);
 return advice?.target.kind==='task'?{...advice,target:advice.target}:null;
}
/** Retain the chosen interval boundary and prior suggestion exclusions. An
 * elapsed estimate cannot turn into a new or longer gap, even if it fits. */
export function checkInAdviceMatches(seed:CheckInAdviceSeed,owner:string,day:string,zone:string,now:Date,tasks:readonly Task[],cards:readonly ProjectCard[],blocks:readonly NamedStudyBlock[],additionalExclusions:readonly string[]=[]):boolean{
 const a=seed.advice,ms=now.getTime();
 if(!owner||seed.owner!==owner||seed.day!==day||seed.zone!==zone||profileDayKey(now,zone)!==day||
    !Number.isFinite(ms)||ms>=a.endsAt||profileDayKey(new Date(a.at),zone)!==day)return false;
 if(a.mode==='direct-gap'){
  if(ms<a.at||!Number.isFinite(a.until)||!Number.isFinite(a.restEndsAt)||a.endsAt>a.until)return false;
  const choice=chooseFreeTimeActivity(tasks,cards,now,new Date(a.endsAt),{timeZone:zone,commitments:blocks,reserveFirstMinutes:remainingReservedRest(a.restEndsAt,ms),excludedIds:new Set(additionalExclusions)});
  const target=checkInAdviceTarget(choice,tasks);
  return !!target&&JSON.stringify(target)===JSON.stringify(a.target);
 }
 const plan=planDayCheckIn(tasks,{checkedInAt:new Date(a.at),now,travel:a.travel,rest:a.rest,window:a.window,exclude:new Set([...a.excluded,...additionalExclusions]),timeZone:zone,studyBlocks:blocks,cards});
 if(plan.kind!=='proposal'||plan.startsAt.getTime()<a.startsAt||plan.endsAt.getTime()!==a.endsAt)return false;
 const target=checkInAdviceTarget(plan.choice,tasks);
 return !!target&&JSON.stringify(target)===JSON.stringify(a.target);
}
/** Server snapshot carries pending ordinary/virtual occurrences including
 * previous-day timed carryover. Preserve the local ordering of equal
 * priority tasks, and retain local checked titles solely to avoid duplicate
 * learning suggestions. No private card or care data is sent to the server. */
export function checkInSnapshotTasks(rows:readonly AgendaPlanSource[],local:readonly HomeTaskItem[]):{tasks:Task[];excluded:string[]}{
 const order=new Map(local.map((row,index)=>[row.id,index]));
 const pending=rows.map(row=>({id:row.id,task_id:row.task_id,title:row.title,kind:row.kind,occurrence_date:row.day,status:'pending' as const,important:row.important,duration_min:row.minutes,scheduled_at:row.at,schedule_time:row.clock}))
  .sort((a,b)=>(order.get(a.id)??Number.MAX_SAFE_INTEGER)-(order.get(b.id)??Number.MAX_SAFE_INTEGER)||a.id.localeCompare(b.id));
 const pendingIds=new Set(pending.map(row=>row.id));
 return {tasks:[...pending,...local.filter(row=>row.status!=='pending'&&!pendingIds.has(row.id))],excluded:rows.filter(row=>row.locked||row.virtual).map(row=>row.id)};
}
export function checkInAdviceTimelineEntry(seed:CheckInAdviceSeed,tasks:readonly HomeTaskItem[],cards:readonly ProjectCard[]):TimelineEntry|null{
 const target=seed.advice.target;
 if(target.kind==='learning')return null;
 const rows=agendaTimeline(tasks,cards,[],seed.day,seed.zone);
 return rows.find(row=>target.kind==='task'?row.source==='task'&&row.taskId===target.id&&row.day===seed.day&&row.status==='pending':
   row.source==='study'&&row.studyRef?.cardId===target.cardId&&row.studyRef?.sessionId===target.session.id&&row.day===seed.day&&row.status==='pending')??null;
}
