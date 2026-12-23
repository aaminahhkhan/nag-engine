import {validProjectDate,type ProjectCard} from './projects';

export type CarryReview={id:string;title:string;effort:number;important:boolean;durationMinutes:number|null};
export type RecoveryRow={id:string;taskId:string;status:'pending'|'done'|'skipped';title:string|null;kind:'one_off'|'routine'|null;unavailable:boolean;carriedOn:string|null;carryReview:CarryReview|null};
export type CarryReceipt={sourceOccurrenceId:string;successorTaskId:string;successorOccurrenceId:string;targetDay:string};
export type RecoverySnapshot={day:string;closed:boolean;rows:RecoveryRow[]};

/** Yesterday first; never use the device's calendar or cross the bounded window. */
export function recoveryDays(today:string):string[]{
 if(!validProjectDate(today))return [];
 const at=Date.parse(today+'T00:00:00Z');
 return Array.from({length:7},(_,i)=>new Date(at-(i+1)*86400000).toISOString().slice(0,10));
}
export function parseRecoverySnapshot(value:unknown,owner:string,today:string,zone:string,day:string):RecoverySnapshot|null{
 if(!owner||!recoveryDays(today).includes(day)||!zone||!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(v.owner_id!==owner||v.profile_day!==today||v.profile_timezone!==zone||v.day!==day||typeof v.closed!=='boolean'||!Array.isArray(v.rows)||v.rows.length>1000)return null;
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
  let carryReview:CarryReview|null=null;
  if(r.can_carry===true){
   if(!v.closed||r.carried_on!=null||r.status!=='pending'||r.kind!=='one_off'||r.unavailable||typeof r.title!=='string'||
    typeof r.effort!=='number'||!Number.isInteger(r.effort)||r.effort<1||r.effort>5||typeof r.important!=='boolean'||
    (r.duration_min!==null&&(typeof r.duration_min!=='number'||!Number.isSafeInteger(r.duration_min)||r.duration_min<1)))return null;
   carryReview={id:r.id,title:r.title,effort:r.effort,important:r.important,durationMinutes:r.duration_min as number|null};
  }
  ids.add(r.id);
  rows.push({id:r.id,taskId:r.task_id,status:r.status,title:r.title as string|null,kind:r.kind as RecoveryRow['kind'],unavailable:r.unavailable,carriedOn:r.carried_on as string|null??null,carryReview});
 }
 return {day,closed:v.closed,rows};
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
   if(!card.completed&&!s.complete&&s.day===day)missed.push({cardId:card.id,sessionId:s.id,title:card.title,topic:s.topic,minutes:s.minutes,linked:s.onAgenda===true});
  }
 }
 return {credited,missed};
}
