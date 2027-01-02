import {validProjectDate} from './projects';
export type GuestTaskKind='one_off'|'routine';
export type GuestTaskInput={title:string;kind:GuestTaskKind;effort:number;important:boolean;scheduleTime:string;durationMinutes?:number|null;routineDays?:number[];occurrenceDate:string};
export type GuestPlanTask={id:string;title:string;kind:GuestTaskKind;effort:number;important:boolean;scheduleTime:string;durationMinutes:number|null;routineDays:number[];occurrenceDate:string;createdAt:string;completed:boolean;completedOn?:string;completedDays?:string[]};
export type GuestImportReview={task:GuestPlanTask;accountId:string;targetDate:string|null;reviewedDay:string;zone:string};
export type GuestImportArchive={task:GuestPlanTask;confirmedAt:string;targetDate:string|null};
export type GuestPlanStore={version:1;ownerId:string;tasks:GuestPlanTask[];pendingImports?:GuestImportReview[];importArchive?:GuestImportArchive[]};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,TIME=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const MAX_HISTORY=4000,MAX_TASKS=500;
const dateValid=(s:unknown):s is string=>typeof s==='string'&&validProjectDate(s);
const dayAdd=(value:string,n:number)=>new Date(Date.parse(value+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const uuid=(s:unknown):s is string=>typeof s==='string'&&UUID.test(s);
function validTask(value:unknown):value is GuestPlanTask{
 if(!value||typeof value!=='object')return false;
 const t=value as Record<string,unknown>;
 return uuid(t.id)&&typeof t.title==='string'&&t.title.trim().length>0&&t.title.length<=160&&(t.kind==='one_off'||t.kind==='routine')&&Number.isInteger(t.effort)&&Number(t.effort)>=1&&Number(t.effort)<=5&&typeof t.important==='boolean'&&typeof t.scheduleTime==='string'&&(!t.scheduleTime||TIME.test(t.scheduleTime))&&(t.durationMinutes===null||(Number.isInteger(t.durationMinutes)&&Number(t.durationMinutes)>0&&Number(t.durationMinutes)<=1440))&&Array.isArray(t.routineDays)&&t.routineDays.every(d=>Number.isInteger(d)&&Number(d)>=1&&Number(d)<=7)&&(t.kind==='one_off'||t.routineDays.length>0)&&dateValid(t.occurrenceDate)&&typeof t.createdAt==='string'&&!Number.isNaN(Date.parse(t.createdAt))&&typeof t.completed==='boolean'
 &&(t.completedOn===undefined||t.kind==='one_off'&&t.completed===true&&dateValid(t.completedOn))
 &&(t.completedDays===undefined||t.kind==='routine'&&Array.isArray(t.completedDays)&&t.completedDays.length<=MAX_HISTORY&&t.completedDays.every(dateValid)&&new Set(t.completedDays).size===t.completedDays.length&&t.completedDays.every((d,i,a)=>i===0||d>a[i-1]));
}
function validReview(value:unknown):value is GuestImportReview{
 if(!value||typeof value!=='object')return false;const r=value as Record<string,unknown>;
 if(!validTask(r.task)||!uuid(r.accountId)||!dateValid(r.reviewedDay)||typeof r.zone!=='string'||!r.zone)return false;
 try{new Intl.DateTimeFormat('en',{timeZone:r.zone});}catch{return false;}
 return dateValid(r.targetDate)&&r.targetDate===(r.task.occurrenceDate<r.reviewedDay?r.reviewedDay:r.task.occurrenceDate);
}
function validArchive(value:unknown):value is GuestImportArchive{
 if(!value||typeof value!=='object')return false;const a=value as Record<string,unknown>;
 return validTask(a.task)&&typeof a.confirmedAt==='string'&&Number.isFinite(Date.parse(a.confirmedAt))&&(a.targetDate===null||dateValid(a.targetDate));
}
export const guestTaskSame=(a:GuestPlanTask,b:GuestPlanTask)=>JSON.stringify(a)===JSON.stringify(b);
/** Strict decoder leaves damaged bytes untouched. Old boolean-only routine
 * checks remain legacy facts with no invented date. */
export function decodeGuestPlan(raw:string|null,ownerId:string):GuestPlanStore{
 if(raw===null)return {version:1,ownerId,tasks:[]};
 const parsed:unknown=JSON.parse(raw);if(!parsed||typeof parsed!=='object')throw new Error('The offline plan is damaged.');
 const v=parsed as Record<string,unknown>;
 if(v.version!==1||v.ownerId!==ownerId||!Array.isArray(v.tasks)||!v.tasks.every(validTask))throw new Error('The offline plan is damaged or belongs to another guest.');
 const tasks=v.tasks as GuestPlanTask[],ids=new Set(tasks.map(t=>t.id));
 if(ids.size!==tasks.length)throw new Error('The offline plan contains duplicate task IDs.');
 if(v.pendingImports!==undefined&&(!Array.isArray(v.pendingImports)||!v.pendingImports.every(validReview)||new Set(v.pendingImports.map(r=>r.task.id)).size!==v.pendingImports.length||!v.pendingImports.every(r=>tasks.some(t=>guestTaskSame(t,r.task)))))throw new Error('The offline import review is damaged. No data was changed.');
 if(v.importArchive!==undefined&&(!Array.isArray(v.importArchive)||!v.importArchive.every(validArchive)||new Set(v.importArchive.map(a=>a.task.id)).size!==v.importArchive.length||v.importArchive.some(a=>ids.has(a.task.id))))throw new Error('The offline import archive is damaged. No data was changed.');
 return {version:1,ownerId,tasks:tasks.map(t=>({...t,routineDays:[...t.routineDays],...(t.completedDays?{completedDays:[...t.completedDays]}:{})})),...(v.pendingImports!==undefined?{pendingImports:v.pendingImports as GuestImportReview[]}:{}),...(v.importArchive!==undefined?{importArchive:v.importArchive as GuestImportArchive[]}:{})};
}
export function createGuestPlanTask(input:GuestTaskInput,id:string,createdAt:string):GuestPlanTask{
 const days=[...new Set(input.routineDays??[])].sort((a,b)=>a-b),task:GuestPlanTask={id,title:input.title.trim(),kind:input.kind,effort:input.effort,important:input.important,scheduleTime:input.scheduleTime.trim(),durationMinutes:input.durationMinutes??null,routineDays:input.kind==='routine'?days:[],occurrenceDate:input.occurrenceDate,createdAt,completed:false,...(input.kind==='routine'?{completedDays:[]}: {})};
 if(!validTask(task))throw new Error('Enter a valid title, date, time, duration and repeat days.');return task;
}
export function upsertGuestTask(s:GuestPlanStore,t:GuestPlanTask):GuestPlanStore{
 if(!s.ownerId||!validTask(t)||s.pendingImports?.some(r=>r.task.id===t.id)||s.importArchive?.some(a=>a.task.id===t.id))throw new Error('Invalid offline plan update.');
 if(!s.tasks.some(x=>x.id===t.id)&&s.tasks.length>=MAX_TASKS)throw new Error('The local plan limit is 500 tasks.');
 return {...s,tasks:s.tasks.some(x=>x.id===t.id)?s.tasks.map(x=>x.id===t.id?t:x):[...s.tasks,t]};
}
export function guestTaskOccurs(task:GuestPlanTask,day:string):boolean{
 if(!dateValid(day)||day<task.occurrenceDate)return false;
 return task.kind==='one_off'?day===task.occurrenceDate:task.routineDays.includes(new Date(day+'T00:00:00Z').getUTCDay()||7);
}
export function guestTaskCompletedOn(task:GuestPlanTask,day:string):boolean{return task.kind==='one_off'?task.completed:!!task.completedDays?.includes(day);}
export function guestNextRoutineDate(task:GuestPlanTask,day:string):string|null{
 if(task.kind!=='routine'||!dateValid(day))return null;
 const first=task.occurrenceDate>day?task.occurrenceDate:day;
 for(let i=0;i<=6;i++){const d=dayAdd(first,i);if(guestTaskOccurs(task,d))return d;}
 return null;
}
export function guestCanToggle(task:GuestPlanTask,day:string):boolean{
 return dateValid(day)&&(task.kind==='one_off'?task.occurrenceDate<=day:guestTaskOccurs(task,day));
}
export function toggleGuestTaskOnDay(s:GuestPlanStore,id:string,day:string):GuestPlanStore{
 const task=s.tasks.find(t=>t.id===id);if(!task||!guestCanToggle(task,day)||s.pendingImports?.some(r=>r.task.id===id))throw new Error('That item is not available for this date or has a pending import.');
 if(task.kind==='routine'){
  const previous=task.completedDays??[],marked=previous.includes(day);
  if(!marked&&previous.length>=MAX_HISTORY)throw new Error('The local history is full. Your existing dates were retained.');
  // Preserve a legacy undated boolean instead of inventing its historical day.
  return upsertGuestTask(s,{...task,completedDays:marked?previous.filter(d=>d!==day):[...previous,day].sort()});
 }
 if(task.completed){const {completedOn:_,...rest}=task;return upsertGuestTask(s,{...rest,completed:false});}
 return upsertGuestTask(s,{...task,completed:true,completedOn:day});
}
/** Legacy API only; the actual guest screen uses exact day-based toggles. */
export function toggleGuestTask(s:GuestPlanStore,id:string):GuestPlanStore{return {...s,tasks:s.tasks.map(t=>t.id===id?{...t,completed:!t.completed}:t)};}
export function removeGuestTask(s:GuestPlanStore,id:string):GuestPlanStore{
 if(s.pendingImports?.some(r=>r.task.id===id))throw Error('Finish or recover the reviewed import before removing that local task.');
 return {...s,tasks:s.tasks.filter(t=>t.id!==id)};
}
export function editGuestTask(s:GuestPlanStore,reviewed:GuestPlanTask,input:GuestTaskInput):GuestPlanStore{
 const current=s.tasks.find(t=>t.id===reviewed.id);if(!current||!guestTaskSame(current,reviewed))throw Error('This task changed. Reopen it before saving.');
 if(current.kind==='one_off'&&current.completed)throw Error('Undo the local completion before changing this task.');
 const hasHistory=current.completed||!!current.completedDays?.length;
 if(hasHistory&&(input.kind!==current.kind||input.occurrenceDate!==current.occurrenceDate))throw Error('Keep the recorded habit and its start date. You can edit future repeat days, time and details.');
 const next=createGuestPlanTask(input,current.id,current.createdAt);
 return upsertGuestTask(s,{...next,completed:current.completed,...(current.completedOn?{completedOn:current.completedOn}:{}),...(next.kind==='routine'?{completedDays:current.completedDays??[]}: {})});
}
export function makeGuestImportReview(task:GuestPlanTask,accountId:string,day:string,zone:string):GuestImportReview{
 const targetDate=task.occurrenceDate<day?day:task.occurrenceDate;
 const review={task,accountId,reviewedDay:day,zone,targetDate};if(!validReview(review))throw Error('Review an exact task and account calendar before importing.');return review;
}
export const guestReviewSame=(a:GuestImportReview,b:GuestImportReview)=>a.accountId===b.accountId&&a.targetDate===b.targetDate&&a.reviewedDay===b.reviewedDay&&a.zone===b.zone&&guestTaskSame(a.task,b.task);
export function beginGuestImport(s:GuestPlanStore,review:GuestImportReview):GuestPlanStore{
 if(!validReview(review)||!s.tasks.some(t=>guestTaskSame(t,review.task)))throw Error('The local task changed. Review it again.');
 const pending=s.pendingImports??[],prior=pending.find(r=>r.task.id===review.task.id);
 if(prior){if(!guestReviewSame(prior,review))throw Error('A different import is pending. Keep the local task and recover that review first.');return s;}
 return {...s,pendingImports:[...pending,review]};
}
export function confirmGuestImport(s:GuestPlanStore,review:GuestImportReview,confirmedAt:string):GuestPlanStore{
 if(!s.pendingImports?.some(r=>guestReviewSame(r,review))||!s.tasks.some(t=>guestTaskSame(t,review.task))||!Number.isFinite(Date.parse(confirmedAt)))throw Error('Could not confirm the exact local review. Keep the local copy and retry.');
 return {...s,tasks:s.tasks.filter(t=>t.id!==review.task.id),pendingImports:s.pendingImports.filter(r=>r.task.id!==review.task.id),importArchive:[...(s.importArchive??[]),{task:review.task,targetDate:review.targetDate,confirmedAt}]};
}
/** Only call after the server explicitly confirms no receipt for this exact review. */
export function reopenGuestImport(s:GuestPlanStore,review:GuestImportReview):GuestPlanStore{
 if(!s.pendingImports?.some(r=>guestReviewSame(r,review))||!s.tasks.some(t=>guestTaskSame(t,review.task)))throw Error('The pending import changed. Keep the local copy and review again.');
 return {...s,pendingImports:s.pendingImports.filter(r=>!guestReviewSame(r,review))};
}
export function guestImportPayload(review:GuestImportReview){
 const t=review.task;
 return {title:t.title,kind:t.kind,effort:t.effort,important:t.important,schedule_time:t.scheduleTime?t.scheduleTime+':00':null,
  duration_min:t.durationMinutes,recurrence:t.kind==='routine'?{days:[...new Set(t.routineDays)].sort((a,b)=>a-b)}:null,occurrence_date:review.targetDate};
}
export function verifiedGuestImportReceipt(value:unknown,review:GuestImportReview):boolean{
 if(!value||typeof value!=='object')return false;const r=value as Record<string,unknown>,p=guestImportPayload(review),v=r.request;
 if(r.owner_id!==review.accountId||r.import_id!==review.task.id||!uuid(r.task_id)||!(r.occurrence_id===null||uuid(r.occurrence_id))||typeof r.imported!=='boolean'||!v||typeof v!=='object')return false;
 const raw=v as Record<string,unknown>;
 return Object.keys(raw).length===Object.keys(p).length&&Object.keys(p).every(key=>key==='recurrence'?JSON.stringify(raw[key])===JSON.stringify(p.recurrence):raw[key]===p[key as keyof typeof p]);
}

/** Advisory wall-clock review for the guest's device-local plan. It does
 * not infer a duration, change a date, resolve DST, or claim free time.
 * A one-off checks its stated date; a routine checks its first seven
 * calendar days from the later of today and the stated start. */
export type GuestTimingReview={
 day:string;start:string;end:string;
 overlaps:{day:string;otherId:string;otherTitle:string;otherDay:string;otherTime:string;otherMinutes:number}[];
 unknown:number;signature:string;
};
export function reviewGuestTiming(tasks:readonly GuestPlanTask[],input:GuestTaskInput,today:string,excludeId?:string):GuestTimingReview{
 if(!dateValid(today)||!dateValid(input.occurrenceDate))throw Error('Choose a valid local calendar date.');
 const candidate=createGuestPlanTask(input,'00000000-0000-4000-8000-000000000001','2000-01-01T00:00:00Z');
 const first=candidate.kind==='routine'&&today>candidate.occurrenceDate?today:candidate.occurrenceDate;
 const days=Array.from({length:candidate.kind==='routine'?7:1},(_,i)=>dayAdd(first,i)).filter(dateValid);
 const overlaps:GuestTimingReview['overlaps']=[],unknown=new Set<string>();
 const minute=(date:string,time:string)=>Date.parse(date+'T'+time+':00Z')/60000;
 if(candidate.scheduleTime&&candidate.durationMinutes!==null){
  for(const day of days){
   if(!guestTaskOccurs(candidate,day))continue;
   const start=minute(day,candidate.scheduleTime),end=start+candidate.durationMinutes;
   for(const other of tasks){
    if(other.id===excludeId)continue;
    for(const otherDay of [dayAdd(day,-1),day,dayAdd(day,1)].filter(dateValid)){
     if(!guestTaskOccurs(other,otherDay)||guestTaskCompletedOn(other,otherDay))continue;
     if(!other.scheduleTime||other.durationMinutes===null){
      // An unknown duration is not evidence that time is free or busy.
      if(otherDay===day||otherDay<day&&other.scheduleTime&&other.durationMinutes===null)unknown.add(other.id+':'+otherDay);
      continue;
     }
     const otherStart=minute(otherDay,other.scheduleTime),otherEnd=otherStart+other.durationMinutes;
     if(start<otherEnd&&otherStart<end)overlaps.push({day,otherId:other.id,otherTitle:other.title,otherDay,otherTime:other.scheduleTime,otherMinutes:other.durationMinutes});
    }
   }
  }
 }
 overlaps.sort((a,b)=>a.day.localeCompare(b.day)||a.otherDay.localeCompare(b.otherDay)||a.otherTime.localeCompare(b.otherTime)||a.otherId.localeCompare(b.otherId));
 return {day:today,start:first,end:days.at(-1)??first,overlaps,unknown:unknown.size,signature:JSON.stringify([today,excludeId??null,candidate,overlaps,[...unknown].sort()])};
}
