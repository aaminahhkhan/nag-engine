import {previewAgendaBatch,type AgendaPlanSnapshot,type AgendaPlanPreview,type AgendaDateWindow} from './agendaBatchSchedule';
import {activeStudyBlocks,type NamedStudyBlock} from './taskMove';
import {proposeStudySlots,type StudySlot,type StudySlotWindow,type StudySlotSnapshot} from './studySlots';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import type {ProjectCard} from './projects';
import type {LifeSlot} from './lifeDay';

export type MixedDayPriority='study'|'tasks';
export type MixedDayRow={kind:'fixed'|'rest'|'task'|'study';id:string;title:string;detail?:string;startAt:string;endAt:string};
export type MixedDayPreview={
 priority:MixedDayPriority;task:AgendaPlanPreview;study:StudySlot[];studyLeft:number;
 studyWindow:StudySlotWindow;rows:MixedDayRow[];fixed:LifeSlot[];
};

/** Pure staged review of existing saved entities. There is no mixed-domain
 * write: the first domain uses its existing exact reviewed writer; the second
 * is freshly reviewed afterward. Both are planned from one remote snapshot. */
export function previewMixedDay(snapshot:AgendaPlanSnapshot,cards:readonly ProjectCard[],privateBlocks:readonly NamedStudyBlock[],now:Date,window:{start:string;end:string;rest:number},priority:MixedDayPriority):MixedDayPreview|{error:string}{
 if(priority!=='study'&&priority!=='tasks')return {error:'Choose which type of work to review first.'};
 if(cards.some(c=>!!c.focusSession))return {error:'Finish the open focus session before planning more work.'};
 const savedBlocks=[...activeStudyBlocks(cards,now,snapshot.zone),...privateBlocks];
 const base=previewAgendaBatch(snapshot,now,window,savedBlocks);
 if('error'in base)return base;
 const start=uniqueWallTimeDate(snapshot.day,window.start,snapshot.zone);
 if(!start)return {error:'Choose an available profile clock.'};
 const restEnd=new Date(start.getTime()+window.rest*60000);
 if(window.rest&&base.fixed.some(r=>Date.parse(r.startAt)<restEnd.getTime()&&Date.parse(r.endAt)>start.getTime()))return {error:'Your rest overlaps a saved commitment. Choose a free start or a different rest length.'};
 const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:snapshot.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const studyWindow:StudySlotWindow={start:formatter.format(restEnd),end:window.end,...(priority==='tasks'?{taskBufferMinutes:5 as const}:{})};
 // Same pending timed rows as study_slot_snapshot/future_study_slot_snapshot.
 const timed=snapshot.rows.filter(r=>r.at!==null||r.clock!==null);
 if(timed.length>1000)return {error:'Too many scheduled commitments to verify the study window.'};
 const studySnapshot:StudySlotSnapshot={day:snapshot.day,zone:snapshot.zone,at:snapshot.at,today:snapshot.today,tasks:timed.map(({id,day,at,clock,minutes})=>({id,day,at,clock,minutes}))};
 let task=base;
 const plannedTasks=priority==='tasks'?base.plan.rows.map(r=>({id:'mixed-task:'+r.id,day:snapshot.day,clock:r.time,at:r.at,minutes:r.minutes})):[];
 const study=proposeStudySlots(cards,{...studySnapshot,tasks:[...studySnapshot.tasks,...plannedTasks]},studyWindow,privateBlocks,now);
 if('error'in study)return study;
 const studyBlocks:NamedStudyBlock[]=[];
 for(const s of study.slots){
  const at=uniqueWallTimeDate(s.day,s.time,snapshot.zone);
  if(!at)return {error:'A proposed study time could not be verified.'};
  studyBlocks.push({id:'mixed-study:'+JSON.stringify([s.cardId,s.sessionId]),title:s.title,starts_at:at.toISOString(),ends_at:new Date(at.getTime()+s.minutes*60000).toISOString(),domain:'study'});
 }
 if(priority==='study'){
  const next=previewAgendaBatch(snapshot,now,window,[...savedBlocks,...studyBlocks]);
  if('error'in next)return next;
  task=next;
 }
 const rows:MixedDayRow[]=[
  ...base.fixed.map(r=>({kind:'fixed' as const,id:r.id,title:r.title,startAt:r.startAt,endAt:r.endAt})),
  ...(window.rest?[{kind:'rest' as const,id:'mixed-rest',title:'Keep time for rest',startAt:start.toISOString(),endAt:restEnd.toISOString()}]:[]),
  ...task.plan.rows.map(r=>({kind:'task' as const,id:r.id,title:r.title,startAt:r.at,endAt:r.end_at})),
  ...studyBlocks.map((r,i)=>({kind:'study' as const,id:r.id,title:r.title,detail:study.slots[i].exam,startAt:r.starts_at,endAt:r.ends_at}))
 ].sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
 // No proposed task/study may overlap a reservation or the other type. Existing
 // fixed/fixed conflicts are displayed, not silently changed.
 const eligible=rows.filter(r=>r.kind==='task'||r.kind==='study');
 if(eligible.some(a=>rows.some(b=>a!==b&&Date.parse(a.startAt)<Date.parse(b.endAt)&&Date.parse(b.startAt)<Date.parse(a.endAt))))return {error:'A combined plan could not be verified without an overlap.'};
 return {priority,task,study:study.slots,studyLeft:study.left,studyWindow,rows,fixed:base.fixed};
}

/** Independent dated mixed previews from a single verified calendar read.
 * Never move a task or study session to another date, and never present
 * duplicate proposed identities across dates as separate work. */
export function previewMixedWeek(snapshots:readonly AgendaPlanSnapshot[],cards:readonly ProjectCard[],privateBlocks:readonly NamedStudyBlock[],now:Date,windows:readonly AgendaDateWindow[],priority:MixedDayPriority):MixedDayPreview[]|{error:string;day?:string}{
 if(windows.length<2||windows.length>7||windows.length!==snapshots.length)return {error:'Choose two to seven explicit dates.'};
 const tasks=new Set<string>(),occurrences=new Set<string>(),study=new Set<string>(),result:MixedDayPreview[]=[];
 for(let i=0;i<windows.length;i++){
  const w=windows[i],s=snapshots[i],first=snapshots[0];
  if(s.day!==w.day||i>0&&w.day<=windows[i-1].day||s.owner_id!==first.owner_id||s.zone!==first.zone||s.today!==first.today||s.at!==first.at)return {error:'The selected dates or saved calendar changed.'};
  const plan=previewMixedDay(s,cards,privateBlocks,now,w,priority);
  if('error'in plan)return {...plan,day:w.day};
  for(const row of plan.task.plan.rows){
   if(tasks.has(row.task_id)||occurrences.has(row.id))return {error:'The same task appeared more than once. Refresh the saved calendar.'};
   tasks.add(row.task_id);occurrences.add(row.id);
  }
  for(const row of plan.study){
   const key=JSON.stringify([row.cardId,row.sessionId]);
   if(row.day!==w.day||study.has(key))return {error:'The same study block appeared more than once. Refresh the saved cards.'};
   study.add(key);
  }
  result.push(plan);
 }
 return result;
}
