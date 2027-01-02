import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {profileDayKey} from '../clock/profileDay';
import {validProjectDate,type ProjectCard} from './projects';
import {studyClockNeedsReview,studySessionClock,updateStudySession,type StudySessionRef} from './studyWeek';
import type {NamedStudyBlock} from './taskMove';

export type SlotCommitment={id:string;day:string;clock:string|null;at:string|null;minutes:number|null};
export type StudySlotSnapshot={day:string;zone:string;at:string;tasks:SlotCommitment[];today?:string};
export type StudySlotWindow={start:string;end:string;dayOffset?:0|1|2|3|4|5|6;taskBufferMinutes?:5;preferredExamId?:string};
export type StudySlot=StudySessionRef & {title:string;exam:string;day:string;time:string;minutes:number;deadline:string;previous?:{time:string;reminderTime:string|null;source:string}};
export type StudySlotProposal={slots:StudySlot[];left:number}|{error:string};

export function studySlotDay(today:string,offset:number):string|null{
 if(!validProjectDate(today)||!Number.isInteger(offset)||offset<0||offset>6)return null;
 return new Date(Date.parse(today+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
}
export function parseStudySlotSnapshot(raw:unknown,owner:string,day:string,zone:string,today=day):StudySlotSnapshot|null{
 if(!raw||typeof raw!=='object'||!validProjectDate(day)||!validProjectDate(today)||day<today||day>(studySlotDay(today,6)??'')||!owner||!zone)return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==owner||v.day!==day||v.zone!==zone||typeof v.at!=='string'||!Number.isFinite(Date.parse(v.at))||
  profileDayKey(new Date(v.at),zone)!==today||(day!==today&&v.today!==today)||!Array.isArray(v.tasks)||v.tasks.length>1000)return null;
 const seen=new Set<string>(),tasks:SlotCommitment[]=[];
 const yesterday=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 for(const rawTask of v.tasks){
  if(!rawTask||typeof rawTask!=='object')return null;
  const t=rawTask as Record<string,unknown>;
  if(typeof t.id!=='string'||!t.id||seen.has(t.id)||(t.day!==day&&t.day!==yesterday)||
     (t.clock!==null&&(typeof t.clock!=='string'||!validReminderTime(t.clock)))||
     (t.at!==null&&(typeof t.at!=='string'||!Number.isFinite(Date.parse(t.at))))||
     (t.minutes!==null&&(typeof t.minutes!=='number'||!Number.isSafeInteger(t.minutes)||t.minutes<1)))return null;
  seen.add(t.id);tasks.push({id:t.id,day:t.day,clock:t.clock as string|null,at:t.at as string|null,minutes:t.minutes as number|null});
 }
 return {day,zone,at:v.at,tasks,...(day===today?{}:{today})};
}
const buffer=5*60000;
const clockMinutes=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3));
const formatClock=(mins:number)=>String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');
const key=(slot:StudySessionRef)=>JSON.stringify([slot.cardId,slot.sessionId]);
export type StudySlotExamChoice={cardId:string;title:string;deadline:string;sessions:number;minutes:number};
const eligibleUntimed=(card:ProjectCard,s:NonNullable<ProjectCard['studyPlan']>['sessions'][number],day:string)=>
 !s.complete&&s.day===day&&!!s.onAgenda&&card.focusSession?.studyTarget?.id!==s.id&&!studySessionClock(s)&&(!card.dueDate||card.dueDate>=day)&&Number.isInteger(s.minutes)&&s.minutes>=1&&s.minutes<=240;

/** Exact saved exam choices with eligible untimed Agenda blocks on the
 * explicitly selected dates. A preferred exam is only a tie/order policy
 * for this reviewed plan, never a new study session or an automatic move. */
export function studySlotExamChoices(cards:readonly ProjectCard[],days:readonly string[]):StudySlotExamChoice[]{
 const selected=new Set(days.filter(validProjectDate)),counts=new Map<string,number>();
 for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 return cards.filter(c=>c.kind==='exam'&&!c.archived&&!c.completed&&counts.get(c.id)===1)
 .flatMap(c=>{
   const sessions=(c.studyPlan?.sessions??[]).filter(s=>selected.has(s.day)&&eligibleUntimed(c,s,s.day));
   return sessions.length?[{cardId:c.id,title:c.title,deadline:c.dueDate,sessions:sessions.length,minutes:sessions.reduce((sum,s)=>sum+s.minutes,0)}]:[];
 }).sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999')||a.title.localeCompare(b.title)||a.cardId.localeCompare(b.cardId));
}
const preferenceMissing=(cards:readonly ProjectCard[],days:readonly string[],window:StudySlotWindow)=>
 window.preferredExamId!==undefined&&!studySlotExamChoices(cards,days).some(c=>c.cardId===window.preferredExamId);
const preferenceError='The chosen exam no longer has eligible untimed study on these dates. Choose the study order again.';
function windowForStudyDay(cards:readonly ProjectCard[],day:string,window:StudySlotWindow):StudySlotWindow{
 if(!preferenceMissing(cards,[day],window))return window;
 // In a multi-day review the selected exam may have work on only some
 // days. Other days use the standard deadline order. The batch validates
 // that the preference still exists on at least one reviewed date.
 const {preferredExamId,...rest}=window;return rest;
}


/** Choose bounded, explicit, quiet study windows. Never reserve an
 * unsaved spare moment, invent durations, reschedule work, or turn on alarms. */
export function proposeStudySlots(cards:readonly ProjectCard[],snapshot:StudySlotSnapshot,window:StudySlotWindow,protectedBlocks:readonly NamedStudyBlock[],now:Date):StudySlotProposal{
 const {day,zone}=snapshot;
 if(window.taskBufferMinutes!==undefined&&window.taskBufferMinutes!==5)return {error:'The reviewed task buffer changed.'};
 if(preferenceMissing(cards,[day],window))return {error:preferenceError};
 const taskBuffer=(window.taskBufferMinutes??0)*60000;
 const start=uniqueWallTimeDate(day,window.start,zone)?.getTime(),end=uniqueWallTimeDate(day,window.end,zone)?.getTime();
 const current=Math.max(now.getTime(),Date.parse(snapshot.at));
 const originDay=snapshot.today??day;
 if(profileDayKey(now,zone)!==originDay||profileDayKey(new Date(snapshot.at),zone)!==originDay||day<originDay||day>(studySlotDay(originDay,6)??'')||!Number.isFinite(current)||start===undefined||end===undefined||
  start<=current||end<=start||end-start!==(clockMinutes(window.end)-clockMinutes(window.start))*60000)
  return {error:'Choose a future start and end on the selected day, in the profile time zone, without a clock change.'};
 const busy:{start:number;end:number}[]=[];
 for(const t of snapshot.tasks){
  if(t.clock&&!t.at)return {error:'A scheduled task has a time that needs review. Fix its clock before planning study.'};
  if(!t.at)continue;
  const at=Date.parse(t.at);
  if(!Number.isFinite(at)||profileDayKey(new Date(at),zone)!==t.day || (t.clock && uniqueWallTimeDate(t.day,t.clock,zone)?.getTime()!==at))return {error:'A task time could not be verified.'};
  if(at-taskBuffer>=end)continue;
  if(!t.minutes)return {error:'A scheduled task has no duration. Add an estimate before planning around it.'};
  if(at+t.minutes*60000+taskBuffer>start)busy.push({start:at-taskBuffer,end:at+t.minutes*60000+taskBuffer});
 }
 for(const block of protectedBlocks){
  const a=Date.parse(block.starts_at),b=Date.parse(block.ends_at);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return {error:'Protected time could not be checked.'};
  if(a<end&&b>start)busy.push({start:a,end:b});
 }
 const previous=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const candidates:StudySlot[]=[];
 for(const card of cards){
  if(card.kind!=='exam'||card.archived||card.completed)continue;
  for(const s of card.studyPlan?.sessions??[]){
   if(s.complete||s.day<previous||s.day>day)continue;
   const clock=studySessionClock(s);
   if(clock){
    const a=uniqueWallTimeDate(s.day,clock,zone)?.getTime();
    if(a===undefined||!Number.isSafeInteger(s.minutes)||s.minutes<1||s.minutes>240)return {error:'A study time needs review before new slots can be planned.'};
    if(a<end&&a+s.minutes*60000>start)busy.push({start:a,end:a+s.minutes*60000});
   }else if(eligibleUntimed(card,s,day)){
    candidates.push({cardId:card.id,sessionId:s.id,title:s.topic||card.title,exam:card.title,day,time:'',minutes:s.minutes,deadline:card.dueDate});
   }
  }
 }
 candidates.sort((a,b)=>Number(b.cardId===window.preferredExamId)-Number(a.cardId===window.preferredExamId)||(a.deadline||'9999').localeCompare(b.deadline||'9999')||key(a).localeCompare(key(b)));
 const slots:StudySlot[]=[];
 for(const candidate of candidates){
  let at=start;
  const duration=candidate.minutes*60000;
  for(const block of [...busy].sort((a,b)=>a.start-b.start||a.end-b.end)){
   if(at+duration<=block.start)break;
   if(at<block.end)at=start+Math.ceil((block.end-start)/60000)*60000;
  }
  if(at+duration>end)continue;
  // The window endpoints require equal real/wall duration. Still check each
  // selected minute to avoid rounding a legacy timestamp across an offset.
  const elapsed=Math.ceil((at-start)/60000);
  const planned=formatClock(clockMinutes(window.start)+elapsed);
  const rounded=uniqueWallTimeDate(day,planned,zone)?.getTime();
  if(rounded===undefined||rounded<at||rounded+duration>end||busy.some(b=>b.start<rounded+duration&&b.end>rounded))continue;
  slots.push({...candidate,time:planned});
  busy.push({start:rounded-buffer,end:rounded+duration+buffer});
 }
 return {slots,left:candidates.length-slots.length};
}

/** Apply only the exact reviewed selected rows to the latest saved cards. */
export function applyStudySlots(cards:ProjectCard[],snapshot:StudySlotSnapshot,window:StudySlotWindow,protectedBlocks:readonly NamedStudyBlock[],now:Date,selected:readonly StudySlot[]):ProjectCard[]|null{
 if(!selected.length)return null;
 const proposal=proposeStudySlots(cards,snapshot,window,protectedBlocks,now);
 if('error'in proposal)return null;
 const fresh=new Map(proposal.slots.map(slot=>[key(slot),slot]));
 let next=cards;
 for(const slot of selected){
  const match=fresh.get(key(slot));
  if(!match||JSON.stringify(match)!==JSON.stringify(slot))return null;
  fresh.delete(key(slot));
  const s=next.find(c=>c.id===slot.cardId)?.studyPlan?.sessions.find(s=>s.id===slot.sessionId);
  if(!s)return null;
  const changed=updateStudySession(next,slot,{kind:'edit',fields:{day:s.day,minutes:s.minutes,topic:s.topic,onAgenda:true,plannedTime:slot.time,reminderTime:null}},snapshot.today??snapshot.day,snapshot.zone);
  if(changed===next)return null;
  next=changed;
 }
 return next;
}

/** A delay does not make a new free window. Only one explicitly selected,
 * linked, pending timed study session from today may be moved into the
 * explicitly selected next-seven-day window. No exam-day move is inferred. */
export function delayedStudyChoices(cards:readonly ProjectCard[],day:string,zone:string):StudySlot[]{
 return cards.flatMap(card=>{
  if(card.kind!=='exam'||card.archived||card.completed||!card.studyPlan||card.dueDate&&card.dueDate<day||cards.filter(c=>c.id===card.id).length!==1)return [];
  return card.studyPlan.sessions.flatMap(s=>{
   const time=studySessionClock(s);
   if(s.day!==day||s.complete||card.focusSession?.studyTarget?.id===s.id||!s.onAgenda||!time||studyClockNeedsReview(s,zone)||!uniqueWallTimeDate(day,time,zone)||!Number.isInteger(s.minutes)||s.minutes<1||s.minutes>240||card.studyPlan!.sessions.filter(x=>x.id===s.id).length!==1)return [];
   return [{cardId:card.id,sessionId:s.id,title:s.topic||card.title,exam:card.title,day,time,minutes:s.minutes,deadline:card.dueDate,previous:{time,reminderTime:s.reminderTime??null,source:JSON.stringify(s)}}];
  });
 }).sort((a,b)=>a.time.localeCompare(b.time)||key(a).localeCompare(key(b)));
}

export function proposeDelayedStudySlot(cards:readonly ProjectCard[],snapshot:StudySlotSnapshot,window:StudySlotWindow,blocks:readonly NamedStudyBlock[],now:Date,source:StudySlot):StudySlotProposal{
 const today=snapshot.today??snapshot.day;
 if(profileDayKey(now,snapshot.zone)!==today||source.day!==today||snapshot.day<today||snapshot.day>(studySlotDay(today,6)??''))
  return {error:'Choose an available date in the next seven profile days.'};
 const fresh=delayedStudyChoices(cards,today,snapshot.zone).find(s=>key(s)===key(source));
 if(!fresh||JSON.stringify(fresh)!==JSON.stringify(source)||!source.previous)return {error:'That study session changed. Choose it again before reviewing.'};
 if(snapshot.day===today&&window.start<=source.time)return {error:'Choose a free window after the original study start.'};
 if(snapshot.day!==today&&source.deadline&&snapshot.day>=source.deadline)return {error:'Choose a day before the saved exam date.'};
 // Reuse the quiet planner: release only the selected original reservation and
 // suppress other untimed candidates. All other timed work remains protected.
 const projection=cards.map(c=>!c.studyPlan?c:{...c,studyPlan:{...c.studyPlan,sessions:c.studyPlan.sessions.map(s=>{
  if(c.id===source.cardId&&s.id===source.sessionId)return {...s,day:snapshot.day,plannedTime:null,reminderTime:null};
  return studySessionClock(s)?s:{...s,onAgenda:false};
 })}});
 const proposed=proposeStudySlots(projection,snapshot,window,blocks,now);
 if('error'in proposed)return proposed;
 return {...proposed,slots:proposed.slots.map(slot=>({...slot,previous:source.previous}))};
}
export function applyDelayedStudySlot(cards:ProjectCard[],snapshot:StudySlotSnapshot,window:StudySlotWindow,blocks:readonly NamedStudyBlock[],now:Date,source:StudySlot,selected:readonly StudySlot[]):ProjectCard[]|null{
 const proposed=proposeDelayedStudySlot(cards,snapshot,window,blocks,now,source);
 if('error'in proposed||selected.length!==1||proposed.slots.length!==1||JSON.stringify(proposed.slots[0])!==JSON.stringify(selected[0]))return null;
 const item=cards.find(c=>c.id===source.cardId)?.studyPlan?.sessions.find(s=>s.id===source.sessionId);
 if(!item)return null;
 const next=updateStudySession(cards,source,{kind:'edit',fields:{day:selected[0].day,minutes:item.minutes,topic:item.topic,onAgenda:true,plannedTime:selected[0].time,reminderTime:null}},snapshot.today??snapshot.day,snapshot.zone);
 return next===cards?null:next;
}

/** A batch is a single read-only remote snapshot of explicit profile dates.
 * A malformed or incomplete response invalidates the entire review. */
export function parseStudySlotBatchSnapshot(raw:unknown,owner:string,today:string,zone:string,days:readonly string[]):StudySlotSnapshot[]|null{
 if(!raw||typeof raw!=='object'||days.length<2||days.length>7||new Set(days).size!==days.length)return null;
 const v=raw as Record<string,unknown>,ordered=[...days].sort();
 if(v.owner_id!==owner||v.today!==today||v.zone!==zone||!Array.isArray(v.snapshots)||v.snapshots.length!==ordered.length)return null;
 const out:StudySlotSnapshot[]=[];
 for(let i=0;i<ordered.length;i++){
  const row=parseStudySlotSnapshot(v.snapshots[i],owner,ordered[i],zone,today);
  if(!row||out.length&&row.at!==out[0].at)return null;
  out.push(row);
 }
 return out;
}
export type StudySlotDayWindow={day:string;window:StudySlotWindow};
export type StudySlotBatchWindows=StudySlotWindow|readonly StudySlotDayWindow[];
export type StudySlotDayPlan={day:string;window:StudySlotWindow;slots:StudySlot[];left:number};
function resolveBatchWindows(snapshots:readonly StudySlotSnapshot[],values:StudySlotBatchWindows):Map<string,StudySlotWindow>|null{
 const out=new Map<string,StudySlotWindow>();
 if(Array.isArray(values)){
  if(values.length!==snapshots.length)return null;
  for(let i=0;i<snapshots.length;i++){
   const item=values[i];if(!item||item.day!==snapshots[i].day||out.has(item.day)||!item.window||typeof item.window.start!=='string'||typeof item.window.end!=='string')return null;
   out.set(item.day,{start:item.window.start,end:item.window.end,...(item.window.taskBufferMinutes!==undefined?{taskBufferMinutes:item.window.taskBufferMinutes}:{}),...(item.window.preferredExamId!==undefined?{preferredExamId:item.window.preferredExamId}:{})});
  }
 }else{
  const common=values as StudySlotWindow;
  if(!common||typeof common.start!=='string'||typeof common.end!=='string')return null;
  for(const snapshot of snapshots)out.set(snapshot.day,{start:common.start,end:common.end,...(common.taskBufferMinutes!==undefined?{taskBufferMinutes:common.taskBufferMinutes}:{}),...(common.preferredExamId!==undefined?{preferredExamId:common.preferredExamId}:{})});
 }
 return out;
}
export type StudySlotBatchProposal={days:StudySlotDayPlan[];slots:StudySlot[];left:number}|{error:string;day:string};
/** Each date has its own saved commitments and may legitimately contain no
 * suitable slot. No date is silently substituted or dropped. */
export function proposeStudySlotBatch(cards:readonly ProjectCard[],snapshots:readonly StudySlotSnapshot[],window:StudySlotBatchWindows,blocks:readonly NamedStudyBlock[],now:Date):StudySlotBatchProposal{
 const plans:StudySlotDayPlan[]=[];let previous='';
 if(!snapshots.length||snapshots.length>7)return {error:'Choose at least one reviewed study day.',day:''};
 const windows=resolveBatchWindows(snapshots,window);if(!windows)return {error:'Each selected date needs its exact free window.',day:''};
 const preferences=new Set([...windows.values()].map(w=>w.preferredExamId).filter((id):id is string=>id!==undefined));
 // The same user preference may apply to several dates, even if only one
 // has a candidate. Refuse a stale or ambiguous preference across the
 // whole set before proposing anything.
 for(const preferredExamId of preferences){
  const scoped=[...windows].filter(([,w])=>w.preferredExamId===preferredExamId).map(([day])=>day);
  if(preferenceMissing(cards,scoped,{start:'',end:'',preferredExamId}))return {error:preferenceError,day:''};
 }
 for(const snapshot of snapshots){
  if(snapshot.day<=previous||snapshot.zone!==snapshots[0].zone||(snapshot.today??snapshot.day)!==(snapshots[0].today??snapshots[0].day))return {error:'The calendar could not be verified.',day:snapshot.day};
  const selectedWindow=windows.get(snapshot.day)!;
  const result=proposeStudySlots(cards,snapshot,windowForStudyDay(cards,snapshot.day,selectedWindow),blocks,now);
  if('error'in result)return {...result,day:snapshot.day};
  plans.push({day:snapshot.day,window:selectedWindow,...result});previous=snapshot.day;
 }
 const slots=plans.flatMap(p=>p.slots);
 if(new Set(slots.map(key)).size!==slots.length)return {error:'A study session has conflicting dates.',day:''};
 return {days:plans,slots,left:plans.reduce((n,p)=>n+p.left,0)};
}
/** Compute every selected write on a temporary value. Any changed or unknown
 * selected record cancels the whole device write, including earlier days. */
export function applyStudySlotBatch(cards:ProjectCard[],snapshots:readonly StudySlotSnapshot[],window:StudySlotBatchWindows,blocks:readonly NamedStudyBlock[],now:Date,selected:readonly StudySlot[]):ProjectCard[]|null{
 if(!selected.length||new Set(selected.map(key)).size!==selected.length)return null;
 const proposal=proposeStudySlotBatch(cards,snapshots,window,blocks,now);
 if('error'in proposal)return null;
 const reviewed=new Map(proposal.slots.map(s=>[key(s),s]));
 const windows=resolveBatchWindows(snapshots,window);if(!windows)return null;
 if(selected.some(s=>JSON.stringify(reviewed.get(key(s)))!==JSON.stringify(s)))return null;
 let next=cards;
 for(const snapshot of snapshots){
  const rows=selected.filter(s=>s.day===snapshot.day);
  if(rows.length){const applied=applyStudySlots(next,snapshot,windowForStudyDay(cards,snapshot.day,windows.get(snapshot.day)!),blocks,now,rows);if(!applied)return null;next=applied;}
 }
 return next;
}
