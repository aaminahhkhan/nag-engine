import {validProjectDate,type ProjectCard} from './projects';
import {normalizeChatNamedDate} from './chatTimeWords';
import type {SavedTaskRow} from './chatSavedTaskLookup';

export type CarryReview={id:string;title:string;effort:number;important:boolean;durationMinutes:number|null};
export type RecoveryStatus='pending'|'done'|'skipped';
export type HistoryCorrection={revision:number;status:RecoveryStatus;reportedOn:string};
export type HistoryCorrectionReview={id:string;title:string;original:RecoveryStatus;previous:RecoveryStatus;revision:number;reported:RecoveryStatus;requestId:string};
const isRecoveryStatus=(value:unknown):value is RecoveryStatus=>value==='pending'||value==='done'||value==='skipped';
export const recoveryStatusLabel=(status:RecoveryStatus)=>status==='done'?'Done':status==='skipped'?'Skipped':'Left open';
export type RecoveryRow={id:string;taskId:string;status:'pending'|'done'|'skipped';title:string|null;kind:'one_off'|'routine'|null;unavailable:boolean;carriedOn:string|null;carryReview:CarryReview|null;canCorrect:boolean;correction:HistoryCorrection|null};
export type CarryReceipt={sourceOccurrenceId:string;successorTaskId:string;successorOccurrenceId:string;targetDay:string};
export type RecoverySnapshot={day:string;closed:boolean;rows:RecoveryRow[]};
/** Ephemeral direction from a verified task lookup to the exact historical
 * entry. The recovery snapshot is still the only source for a correction. */
export type HistoricalTaskFocus={owner:string;today:string;zone:string;day:string;row:SavedTaskRow;reported:'done'|'pending'};
export function historicalTaskFocusCurrent(focus:HistoricalTaskFocus,owner:string,today:string,zone:string,day:string):boolean{
 return focus.owner===owner&&focus.today===today&&focus.zone===zone&&focus.day===day&&focus.row.day===day&&historyDays(today).includes(day);
}
export function sameHistoricalTaskFocus(focus:HistoricalTaskFocus,row:RecoveryRow):boolean{
 const prior=focus.row;
 return prior.id===row.id&&prior.task_id===row.taskId&&prior.title===row.title&&prior.status===row.status&&prior.kind===row.kind&&
  prior.archived===row.unavailable&&prior.corrected_status===(row.correction?.status??null)&&prior.carried_on===row.carriedOn;
}


/** Yesterday first; never use the device's calendar or cross the bounded window. */
export function recoveryDays(today:string):string[]{
 if(!validProjectDate(today))return [];
 const at=Date.parse(today+'T00:00:00Z');
 return Array.from({length:7},(_,i)=>new Date(at-(i+1)*86400000).toISOString().slice(0,10));
}
/** Detail reads may reach further than the correction/carry-forward window.
 * Preserve recoveryDays() as the seven-day mutation eligibility boundary. */
export function historyDays(today:string):string[]{
 if(!validProjectDate(today))return [];
 const at=Date.parse(today+'T00:00:00Z');
 return Array.from({length:30},(_,i)=>new Date(at-(i+1)*86400000).toISOString().slice(0,10));
}
export type PastHistoryIntent={kind:'day'|'outside';day:string}|{kind:'clarify'};
/** Explicit historical read only; no action commands, uncertain dates, or
 * guesses about the user's past. All offsets are from the profile calendar. */
export function pastHistoryIntent(message:string,today:string):PastHistoryIntent|null{
 if(!validProjectDate(today))return null;
 const normalized=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const match=/^(?:what did i (?:do|finish|complete|miss|accomplish|achieve)|(?:what|which) tasks did i (?:do|finish|complete|miss)|(?:show|open|review) (?:me )?(?:my |the )?(?:saved )?(?:task history|agenda history|day history|history|past day)) (?:on |for )?(.+)$/.exec(normalized);
 if(!match)return null;
 const phrase=match[1],days=historyDays(today);
 let day:string|null=null;
 if(phrase==='yesterday')day=days[0];
 else if(phrase==='the day before yesterday'||phrase==='day before yesterday')day=days[1];
 else if(/^\d{1,3} days? ago$/.test(phrase)){
  const distance=Number(phrase.split(' ')[0]);
  if(distance<1)return {kind:'clarify'};
  day=new Date(Date.parse(today+'T00:00:00Z')-distance*86400000).toISOString().slice(0,10);
 }else if(validProjectDate(phrase))day=phrase;
 else day=normalizeChatNamedDate(phrase);
 if(!day)return {kind:'clarify'};
 return {kind:days.includes(day)?'day':'outside',day};
}
export function parseRecoverySnapshot(value:unknown,owner:string,today:string,zone:string,day:string):RecoverySnapshot|null{
 if(!owner||!historyDays(today).includes(day)||!zone||!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(v.owner_id!==owner||v.profile_day!==today||v.profile_timezone!==zone||v.day!==day||typeof v.closed!=='boolean'||!Array.isArray(v.rows)||v.rows.length>1000)return null;
 const recent=recoveryDays(today).includes(day);
 const ids=new Set<string>(),rows:RecoveryRow[]=[];
 for(const raw of v.rows){
  if(!raw||typeof raw!=='object')return null;
  const r=raw as Record<string,unknown>;
  if(typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.task_id!=='string'||!r.task_id||
    (r.status!=='pending'&&r.status!=='done'&&r.status!=='skipped')||
    (r.title!==null&&(typeof r.title!=='string'||!r.title.trim()))||
    (r.kind!==null&&r.kind!=='one_off'&&r.kind!=='routine')||typeof r.unavailable!=='boolean'||
    (!r.unavailable&&(r.title===null||r.kind===null)))return null;
  if(r.carried_on!=null&&(typeof r.carried_on!=='string'||!validProjectDate(r.carried_on)||r.carried_on<=day))return null;
  if(r.can_carry!==undefined&&typeof r.can_carry!=='boolean')return null;
  let correction:HistoryCorrection|null=null;
  if(r.can_correct!==undefined&&typeof r.can_correct!=='boolean')return null;
  if(r.can_correct===true&&(!recent||!v.closed||r.carried_on!=null||typeof r.title!=='string'))return null;
  if(r.correction_revision!=null||r.corrected_status!=null||r.corrected_on!=null){
   if(!v.closed||typeof r.correction_revision!=='number'||!Number.isSafeInteger(r.correction_revision)||r.correction_revision<1||
    !isRecoveryStatus(r.corrected_status)||typeof r.corrected_on!=='string'||!validProjectDate(r.corrected_on)||r.corrected_on<=day)return null;
   correction={revision:r.correction_revision,status:r.corrected_status,reportedOn:r.corrected_on};
  }
  let carryReview:CarryReview|null=null;
  if(r.can_carry===true){
   if(!recent||!v.closed||r.carried_on!=null||(correction&&correction.status!=='pending')||r.status!=='pending'||r.kind!=='one_off'||r.unavailable||typeof r.title!=='string'||
    typeof r.effort!=='number'||!Number.isInteger(r.effort)||r.effort<1||r.effort>5||typeof r.important!=='boolean'||
    (r.duration_min!==null&&(typeof r.duration_min!=='number'||!Number.isSafeInteger(r.duration_min)||r.duration_min<1)))return null;
   carryReview={id:r.id,title:r.title,effort:r.effort,important:r.important,durationMinutes:r.duration_min as number|null};
  }
  ids.add(r.id);
  rows.push({id:r.id,taskId:r.task_id,status:r.status,title:r.title as string|null,kind:r.kind as RecoveryRow['kind'],unavailable:r.unavailable,carriedOn:r.carried_on as string|null??null,carryReview,canCorrect:r.can_correct===true,correction});
 }
 return {day,closed:v.closed,rows};
}
export function parseHistoryCorrectionReceipt(value:unknown,owner:string,zone:string,today:string,day:string,review:HistoryCorrectionReview):boolean{
 if(!value||typeof value!=='object')return false;
 const outer=value as Record<string,unknown>;
 if(outer.outcome!=='saved'||!outer.receipt||typeof outer.receipt!=='object')return false;
 const r=outer.receipt as Record<string,unknown>;
 return r.id===review.requestId&&r.user_id===owner&&r.review_zone===zone&&r.review_day===today&&r.source_day===day&&
  r.occurrence_id===review.id&&r.reviewed_title===review.title&&r.original_status===review.original&&r.reported_status===review.reported&&r.revision===review.revision+1;
}
/** The UI accepts success only for an exact reviewed source, owner and day. */
export function parseCarryReceipt(value:unknown,owner:string,sourceId:string,today:string):CarryReceipt|null{
 if(!owner||!sourceId||!validProjectDate(today)||!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(v.outcome!=='carried'||v.owner_id!==owner||v.source_occurrence_id!==sourceId||v.target_day!==today||
  typeof v.successor_task_id!=='string'||!v.successor_task_id||typeof v.successor_occurrence_id!=='string'||!v.successor_occurrence_id||v.successor_occurrence_id===sourceId)return null;
 return {sourceOccurrenceId:sourceId,successorTaskId:v.successor_task_id,successorOccurrenceId:v.successor_occurrence_id,targetDay:today};
}
export function previousDayRecoveryIntent(message:string):boolean{
 const normalized=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 return /^(review yesterday|review a previous day|review last day|missed day recovery|help me restart today|i missed yesterday)$/.test(normalized);
}
export function recoveryTaskCounts(rows:readonly RecoveryRow[]){
 const counts={pending:0,done:0,skipped:0};for(const row of rows)counts[row.status]++;return counts;
}
export type RecoveryStudy={cardId:string;sessionId:string;title:string;topic:string;minutes:number;linked:boolean};
/** Local study records are separate from the server task history. A completed
 * session is credited on its saved completion date; open past study stays
 * open and can be reviewed in the exact existing card. */
export function recoveryStudy(cards:readonly ProjectCard[],day:string){
 if(!validProjectDate(day))return {credited:0,missed:[] as RecoveryStudy[]};
 let credited=0;const missed:RecoveryStudy[]=[];
 for(const card of cards){
  for(const s of card.studyPlan?.sessions??[]){
   if(!Number.isInteger(s.minutes)||s.minutes<1||s.minutes>240)continue;
   if(s.complete&&(s.completedOn??s.day)===day)credited+=s.minutes;
   if(!card.archived&&!card.completed&&!s.complete&&s.day===day)missed.push({cardId:card.id,sessionId:s.id,title:card.title,topic:s.topic,minutes:s.minutes,linked:s.onAgenda===true});
  }
 }
 return {credited,missed};
}

/** A bounded, read-only return overview: exactly three prior profile days.
 * A missing/unverified receipt is not an empty day. Carry eligibility is the
 * server's existing closed-day rule, never inferred from pending counts. */
export type RecentRecoveryScope={owner:string;today:string;zone:string};
export function recentRecoveryDates(today:string){return recoveryDays(today).slice(0,3);}
export function recentRecoveryIntent(message:string):boolean{
 const text=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 return /^(?:please )?(?:review|show|open) (?:me )?(?:my |the )?(?:last|past|previous) (?:3|three) days(?: of (?:task |agenda )?history)?$/.test(text);
}
export function recentRecoverySummary(snapshots:readonly RecoverySnapshot[],today:string,cards:readonly ProjectCard[]|null){
 return recentRecoveryDates(today).map(day=>{
  const exact=snapshots.filter(s=>s.day===day),snapshot=exact.length===1?exact[0]:null;
  const study=cards===null?null:recoveryStudy(cards,day);
  return {day,task:snapshot?{...recoveryTaskCounts(snapshot.rows),closed:snapshot.closed,eligible:snapshot.rows.filter(row=>row.carryReview!==null).length,corrected:snapshot.rows.filter(row=>row.correction!==null).length}:null,
    study:study?{credited:study.credited,unfinished:study.missed.length}:null};
 });
}
