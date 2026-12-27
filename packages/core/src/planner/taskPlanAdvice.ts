import {validProjectDate} from './projects';
import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {laterProtectedDay,type ProtectedTime} from './protectedTime';
import type {HomeTaskItem} from '../home/taskOrdering';
import type {ProgressHistory} from './progressHistory';
import type {SavedTaskResult} from './chatSavedTaskLookup';

export type PlanAdviceDraft={title:string;day:string;minutes:number|null;kind:'one_off'|'routine'};
export type PlanAdviceInput=Omit<PlanAdviceDraft,'minutes'>&{duration:string};
export type PlanAdviceNote=
 |{kind:'long';title:string;minutes:number}
 |{kind:'capacity';plannedMinutes:number;availableMinutes:number;sleepMinutes:number}
 |{kind:'history';title:string;day:string;minutes:number;consecutiveSkips?:number}
 |{kind:'heavy';planned:number;recentDone:number};
export type PlanAdviceReport={notes:PlanAdviceNote[];todayRequested:boolean;capacityChecked:boolean;weekChecked:boolean;weekPaced?:boolean;pastChecked:number;pastRequested:number};
const minute=60_000,dayMs=86_400_000;
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*dayMs).toISOString().slice(0,10);
const normalizedTitle=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const validMinutes=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=1440;
export function planAdviceDrafts(rows:readonly PlanAdviceInput[],today:string):PlanAdviceDraft[]|null{
 if(!validProjectDate(today)||!rows.length||rows.length>8)return null;
 const latest=shift(today,365),result:PlanAdviceDraft[]=[];
 for(const input of rows){
  const title=input.title.trim(),duration=input.duration.trim(),minutes=duration===''?null:Number(duration);
  if(!title||title.length>120||/[\r\n\u0000]/.test(title)||!validProjectDate(input.day)||input.day<today||input.day>latest||
    !['one_off','routine'].includes(input.kind)||(minutes!==null&&(!/^\d{1,4}$/.test(duration)||!validMinutes(minutes))))return null;
  result.push({title,day:input.day,kind:input.kind,minutes});
 }
 return result;
}
export const planAdviceTitleKey=(row:Pick<PlanAdviceDraft,'title'|'kind'>)=>row.kind+':'+normalizedTitle(row.title);
export const planAdvicePastRange=(today:string)=>({start:shift(today,-30),end:shift(today,-1)});

/** A conservative upper bound, not a guessed waking schedule. Only a saved,
 * verified sleep window removes time from the remaining calendar day. Merge
 * overlapping windows; daylight-saving gaps/ambiguities refuse this estimate. */
function remainingDay(now:Date,today:string,zone:string,sleep:readonly ProtectedTime[]){
 if(profileDayKey(now,zone)!==today)return null;
 const end=uniqueWallTimeDate(shift(today,1),'00:00',zone);
 if(!end||!Number.isFinite(now.getTime())||end.getTime()<=now.getTime())return null;
 const start=now.getTime(),finish=end.getTime();
 const entries=laterProtectedDay(sleep.filter(p=>p.kind==='sleep'),today,zone);
 if(entries.some(p=>!p.startsAt||!p.endsAt))return null;
 const intervals=entries.map(p=>[Math.max(start,Date.parse(p.startsAt!)),Math.min(finish,Date.parse(p.endsAt!))] as const)
   .filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
 let cursor=start,excluded=0;
 for(const [a,b] of intervals){if(b>cursor){excluded+=b-Math.max(a,cursor);cursor=b;}}
 return {availableMinutes:Math.floor((finish-start-excluded)/minute),sleepMinutes:Math.floor(excluded/minute)};
}

/** Advice is a read-only view of an exact draft. Never interpret a pending
 * entry, an explicit carry, a corrected record, or elapsed planned work as
 * proof of failure. No result here writes a task, award, reminder or trust. */
export function reviewTaskPlan(input:{drafts:readonly PlanAdviceDraft[];today:string;zone:string;now:Date;tasks:readonly HomeTaskItem[];verifiedSleep?:readonly ProtectedTime[];progress?:ProgressHistory|null;past?:ReadonlyMap<string,SavedTaskResult|null>}):PlanAdviceReport{
 const {drafts,today,zone,now,tasks,verifiedSleep,progress,past}=input;
 const result:PlanAdviceReport={notes:[],todayRequested:false,capacityChecked:false,weekChecked:false,pastChecked:0,pastRequested:0};
 if(profileDayKey(now,zone)!==today)return result;
 for(const row of drafts)if(validMinutes(row.minutes)&&row.minutes>480)result.notes.push({kind:'long',title:row.title,minutes:row.minutes});
 const todays=drafts.filter(row=>row.day===today);
 result.todayRequested=!!todays.length;
 if(todays.length&&verifiedSleep!==undefined){
  const bound=remainingDay(now,today,zone,verifiedSleep);
  if(bound){
   result.capacityChecked=true;
   // Count only estimates for new work and pending tasks that haven't
   // started by the saved clock. An elapsed start may be partly done.
   const pending=tasks.filter(t=>t.occurrence_date===today&&t.status==='pending'&&
      ((!t.schedule_time&&!t.scheduled_at)||(!!t.scheduled_at&&Date.parse(t.scheduled_at)>now.getTime())));
   const newMinutes=todays.reduce((n,r)=>n+(validMinutes(r.minutes)?r.minutes:0),0);
   const planned=newMinutes+pending.reduce((n,t)=>n+(validMinutes(t.duration_min)?t.duration_min:0),0);
   if(newMinutes>0&&planned>bound.availableMinutes)result.notes.push({kind:'capacity',plannedMinutes:planned,...bound});
  }
 }
 if(todays.length&&progress?.today===today&&progress.zone===zone){
  const before=progress.days.filter(d=>d.day>=shift(today,-7)&&d.day<today);
  const current=progress.days.find(d=>d.day===today);
  const done=before.reduce((sum,d)=>sum+d.done,0);
  // No partial week, open days, or zero baseline used to judge a person.
  if(before.length===7&&before.every((r,i)=>r.day===shift(today,i-7)&&r.closed&&r.pending===0)&&current&&Number.isSafeInteger(done)&&done>0){
   result.weekChecked=true;
   const planned=current.done+current.pending+todays.length;
   if(Number.isSafeInteger(planned)&&planned*7>2*done)result.notes.push({kind:'heavy',planned,recentDone:done});
  }
 }
 const names=new Map<string,PlanAdviceDraft>();
 for(const row of drafts){
  if(!validMinutes(row.minutes))continue;
  const key=planAdviceTitleKey(row),previous=names.get(key);
  if(!previous||row.minutes! > previous.minutes!)names.set(key,row);
 }
 result.pastRequested=names.size;
 for(const [key,row] of names){
  const source=past?.get(key);
  if(source?.outcome!=='found')continue;
  result.pastChecked++;
  const comparable=source.rows.filter(r=>r.day>=shift(today,-30)&&r.day<today&&r.kind===row.kind&&
    normalizedTitle(r.title)===normalizedTitle(row.title));
  const dates=[...new Set(comparable.map(r=>r.day))].sort().reverse();
  let consecutiveSkips=0;
  for(const date of dates){
   const entries=comparable.filter(r=>r.day===date);
   // Even a newer same-name completion without an estimate is a reason
   // not to revive an older skipped-task warning. Only exact comparable
   // skipped entries support the advisory.
   if(entries.length!==1||entries[0].status!=='skipped'||entries[0].carried_on||entries[0].corrected_status||
     !validMinutes(entries[0].minutes)||entries[0].minutes>row.minutes!)break;
   consecutiveSkips++;
  }
  if(consecutiveSkips){
   const last=comparable.find(r=>r.day===dates[0])!;
   result.notes.push({kind:'history',title:row.title,day:last.day,minutes:last.minutes!,...(consecutiveSkips>1?{consecutiveSkips}:{})});
  }
 }
 return result;
}
