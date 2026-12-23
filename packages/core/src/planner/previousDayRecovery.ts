import {validProjectDate,type ProjectCard} from './projects';

export type RecoveryRow={id:string;taskId:string;status:'pending'|'done'|'skipped';title:string|null;kind:'one_off'|'routine'|null;unavailable:boolean};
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
  ids.add(r.id);
  rows.push({id:r.id,taskId:r.task_id,status:r.status,title:r.title as string|null,kind:r.kind as RecoveryRow['kind'],unavailable:r.unavailable});
 }
 return {day,closed:v.closed,rows};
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
