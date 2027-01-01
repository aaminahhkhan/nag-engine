import {validProjectDate,type ProjectCard} from './projects';
import type {SavedTaskQuery,SavedTaskRow} from './chatSavedTaskLookup';
import {validReminderTime} from '../notifications/studyReminders';

export const MAX_PROJECT_TASK_LINKS=12;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId=(value:unknown):value is string=>typeof value==='string'&&uuid.test(value);
const exactKeys=(value:Record<string,unknown>,keys:readonly string[])=>Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const validTitle=(value:unknown):value is string=>typeof value==='string'&&!!value.trim()&&value.length<=120&&!/[\r\n]/.test(value);
const status=(value:unknown):value is 'pending'|'done'|'skipped'=>value==='pending'||value==='done'||value==='skipped';
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);

export type ProjectTaskLink={owner:string;taskId:string;occurrenceId:string;titleAtLink:string;dayAtLink:string};
export type ProjectTaskRead={link:ProjectTaskLink;current:{title:string;day:string;status:'pending'|'done'|'skipped';archived:boolean}|null};
/** Transient exact-reference navigation, never persisted or a write seed. */
export type ProjectTaskOpenSeed={owner:string;today:string;zone:string;original:ProjectCard;selected:ProjectTaskRead};
/** The same exact read-only identity for a selected saved occurrence in ordinary
 * Agenda or X lookup. Routine identities are transient and never saved on a card. */
export type SavedTaskRecordOpenSeed={owner:string;today:string;zone:string;source:'lookup';row:SavedTaskRow;selected:ProjectTaskRead};
export type AgendaRecordOpenSeed=ProjectTaskOpenSeed|SavedTaskRecordOpenSeed;

export type RoutineRecordFacts={clockOverride:boolean;correction:{reportedStatus:SavedTaskRow['status'];revision:number}|null};
export type ProjectTaskRecord={read:ProjectTaskRead;detail:{effort:number;important:boolean;minutes:number|null;clock:string|null;at:string|null;routine?:RoutineRecordFacts}|null};
const validCurrent=(value:ProjectTaskRead['current'])=>!!value&&validTitle(value.title)&&validProjectDate(value.day)&&status(value.status)&&typeof value.archived==='boolean';
export function sameProjectTaskRead(a:ProjectTaskRead,b:ProjectTaskRead,owner:string):boolean{
 return validProjectTaskLinks([a.link],owner)&&validProjectTaskLinks([b.link],owner)&&JSON.stringify(a.link)===JSON.stringify(b.link)&&
  validCurrent(a.current)&&validCurrent(b.current)&&a.current!.title===b.current!.title&&a.current!.day===b.current!.day&&a.current!.status===b.current!.status&&a.current!.archived===b.current!.archived;
}
export function makeProjectTaskOpenSeed(original:ProjectCard,selected:ProjectTaskRead,owner:string,today:string,zone:string):ProjectTaskOpenSeed|null{
 const links=original.taskLinks??[];
 if(!owner||!zone||!validProjectDate(today)||original.archived||!validCurrent(selected.current)||!validProjectTaskLinks(links,owner)||
    !validProjectTaskLinks([selected.link],owner)||!links.some(link=>JSON.stringify(link)===JSON.stringify(selected.link)))return null;
 return {owner,today,zone,original,selected};
}
export function verifyProjectTaskOpenSeed(seed:ProjectTaskOpenSeed,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!seed||seed.owner!==owner||seed.today!==today||seed.zone!==zone||!makeProjectTaskOpenSeed(seed.original,seed.selected,owner,today,zone))return false;
 const matches=cards.filter(card=>card.id===seed.original.id);
 return matches.length===1&&!matches[0].archived&&JSON.stringify(matches[0])===JSON.stringify(seed.original);
}


export function makeSavedTaskRecordOpenSeed(row:SavedTaskRow,owner:string,today:string,zone:string):SavedTaskRecordOpenSeed|null{
 const link=taskOccurrenceReference(row,owner),current={title:row.title,day:row.day,status:row.status,archived:row.archived};
 if(!owner||!zone||!validProjectDate(today)||!link||!validCurrent(current)||row.day<shift(today,-30)||row.day>shift(today,365)||row.archived&&row.day>=today)return null;
 return {owner,today,zone,source:'lookup',row:{...row},selected:{link,current}};
}
export function verifyAgendaRecordOpenSeed(seed:AgendaRecordOpenSeed,owner:string,today:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!seed)return false;
 if('original'in seed)return verifyProjectTaskOpenSeed(seed,owner,today,zone,cards);
 if(seed.source!=='lookup'||seed.owner!==owner||seed.today!==today||seed.zone!==zone)return false;
 const current=makeSavedTaskRecordOpenSeed(seed.row,owner,today,zone);
 return !!current&&sameProjectTaskRead(seed.selected,current.selected,owner);
}
/** A known historical correction cannot silently become “none” in a later
 * exact read. A newer valid correction can replace its displayed value, but
 * evidence disappearing requires the user to refresh the source. */
export function agendaRecordReadStillMatches(seed:AgendaRecordOpenSeed,record:ProjectTaskRecord,owner:string):boolean{
 if(!record.detail||!sameProjectTaskRead(seed.selected,record.read,owner))return false;
 const routine='source'in seed&&seed.row.kind==='routine';
 if(routine!==!!record.detail.routine)return false;
 return !routine||!seed.row.corrected_status||!!record.detail.routine?.correction;
}
/** Account-scoped local references only; the canonical Agenda remains the
 * sole status source. Do not store a second completion or reward record. */
export function validProjectTaskLinks(value:unknown,owner:string):value is ProjectTaskLink[]{
 if(!Array.isArray(value)||value.length>MAX_PROJECT_TASK_LINKS||!owner)return false;
 const tasks=new Set<string>(),occurrences=new Set<string>();
 for(const row of value){
  if(!row||typeof row!=='object'||!exactKeys(row,['owner','taskId','occurrenceId','titleAtLink','dayAtLink'])||
    row.owner!==owner||!isId(row.taskId)||!isId(row.occurrenceId)||!validTitle(row.titleAtLink)||
    typeof row.dayAtLink!=='string'||!validProjectDate(row.dayAtLink))return false;
  const task=row.taskId.toLowerCase(),occurrence=row.occurrenceId.toLowerCase();
  if(tasks.has(task)||occurrences.has(occurrence))return false;
  tasks.add(task);occurrences.add(occurrence);
 }
 return true;
}
/** A named lookup is explicit, bounded, and optional date narrowing does
 * not interpret relative words as part of the title. */
export function projectTaskLinkQuery(title:string,date:string,today:string):SavedTaskQuery|null{
 const name=title.trim().replace(/[ \t]+/g,' '),day=date.trim();
 if(!validTitle(name)||!validProjectDate(today))return null;
 const start=shift(today,-30),end=shift(today,365);
 if(day&&(!validProjectDate(day)||day<start||day>end))return null;
 return {title:name,start:day||start,end:day||end};
}
export function projectTaskLinkFromRow(row:SavedTaskRow,owner:string):ProjectTaskLink|null{
 return row.kind==='one_off'?taskOccurrenceReference(row,owner):null;
}
function taskOccurrenceReference(row:SavedTaskRow,owner:string):ProjectTaskLink|null{
 if(row.kind!=='one_off'&&row.kind!=='routine')return null;
 const candidate:ProjectTaskLink={owner,taskId:row.task_id,occurrenceId:row.id,titleAtLink:row.title,dayAtLink:row.day};
 return validProjectTaskLinks([candidate],owner)?candidate:null;
}
/** Strictly decode the two minimal owner-scoped canonical readbacks.
 * Missing rows are unknown, not a completed task. Reject an unexpected
 * owner, identity, duplicate or malformed result before exposing titles. */
export function readProjectTaskLinks(links:readonly ProjectTaskLink[],owner:string,occurrences:unknown,tasks:unknown):ProjectTaskRead[]|null{
 return readTaskOccurrenceReferences(links,owner,occurrences,tasks,'one_off');
}
/** Only a single transient routine occurrence can use the shared exact reader.
 * Project card links remain strictly one-offs. */
export function readRoutineTaskReference(link:ProjectTaskLink,owner:string,occurrences:unknown,tasks:unknown):ProjectTaskRead|null{
 return readTaskOccurrenceReferences([link],owner,occurrences,tasks,'routine')?.[0]??null;
}
function readTaskOccurrenceReferences(links:readonly ProjectTaskLink[],owner:string,occurrences:unknown,tasks:unknown,kind:SavedTaskRow['kind']):ProjectTaskRead[]|null{
 if(!validProjectTaskLinks(links,owner)||!Array.isArray(occurrences)||!Array.isArray(tasks)||
    occurrences.length>links.length||tasks.length>links.length)return null;
 const expectedTasks=new Map(links.map(link=>[link.taskId,link]));
 const expectedOccurrences=new Map(links.map(link=>[link.occurrenceId,link]));
 const taskRows=new Map<string,{title:string;archived:boolean}>();
 const occurrenceRows=new Map<string,{day:string;status:'pending'|'done'|'skipped'}>();
 for(const row of tasks){
  if(!row||typeof row!=='object'||row.user_id!==owner||!expectedTasks.has(row.id)||taskRows.has(row.id)||
     row.kind!==kind||!validTitle(row.title)||
     !(row.archived_at===null||(typeof row.archived_at==='string'&&Number.isFinite(Date.parse(row.archived_at)))))return null;
  taskRows.set(row.id,{title:row.title,archived:row.archived_at!==null});
 }
 for(const row of occurrences){
  if(!row||typeof row!=='object'||row.user_id!==owner||!expectedOccurrences.has(row.id)||expectedOccurrences.get(row.id)?.taskId!==row.task_id||
     occurrenceRows.has(row.id)||typeof row.occurrence_date!=='string'||!validProjectDate(row.occurrence_date)||!status(row.status))return null;
  occurrenceRows.set(row.id,{day:row.occurrence_date,status:row.status});
 }
 return links.map(link=>{
  const task=taskRows.get(link.taskId),occurrence=occurrenceRows.get(link.occurrenceId);
  return {link,current:task&&occurrence?{...task,...occurrence}:null};
 });
}
/** The same exact ID readback, with the optional saved task details needed
 * when opening the actual record. Status-only lists still read minimal columns.
 * Never infer a clock, estimate or title from a different occurrence. */
export function readProjectTaskRecord(link:ProjectTaskLink,owner:string,occurrences:unknown,tasks:unknown):ProjectTaskRecord|null{
 return readExactTaskRecord(link,owner,occurrences,tasks,'one_off');
}
/** Routine history shows the stored occurrence clock, not today’s series
 * clock, and separately verifies the newest exact historical correction. */
export function readRoutineTaskRecord(link:ProjectTaskLink,owner:string,occurrences:unknown,tasks:unknown,corrections:unknown,today:string):ProjectTaskRecord|null{
 const base=readExactTaskRecord(link,owner,occurrences,tasks,'routine');
 if(!base||!validProjectDate(today)||!Array.isArray(corrections)||corrections.length>1)return null;
 if(!base.read.current||!base.detail)return corrections.length?null:base;
 const current=base.read.current;
 if(current.archived&&current.day>=today)return null;
 let correction:RoutineRecordFacts['correction']=null;
 if(corrections.length){
  const row=corrections[0];
  if(!row||typeof row!=='object'||row.user_id!==owner||row.occurrence_id!==link.occurrenceId||row.task_id!==link.taskId||
     row.source_day!==current.day||current.day>=today||row.original_status!==current.status||!status(row.reported_status)||
     !Number.isSafeInteger(row.revision)||row.revision<1)return null;
  correction={reportedStatus:row.reported_status,revision:row.revision};
 }
 const occurrence=(occurrences as Record<string,unknown>[])[0];
 return {...base,detail:{...base.detail,routine:{clockOverride:occurrence.clock_override===true,correction}}};
}
function readExactTaskRecord(link:ProjectTaskLink,owner:string,occurrences:unknown,tasks:unknown,kind:SavedTaskRow['kind']):ProjectTaskRecord|null{
 const rows=readTaskOccurrenceReferences([link],owner,occurrences,tasks,kind);
 if(!rows||rows.length!==1)return null;
 const read=rows[0];
 if(!read.current)return {read,detail:null};
 const task=(tasks as Record<string,unknown>[])[0],occ=(occurrences as Record<string,unknown>[])[0];
 if(!task||!occ||typeof task.effort!=='number'||!Number.isInteger(task.effort)||task.effort<1||task.effort>5||typeof task.important!=='boolean'||
    !(task.duration_min===null||typeof task.duration_min==='number'&&Number.isInteger(task.duration_min)&&task.duration_min>=1&&task.duration_min<=1440)||
    typeof occ.clock_override!=='boolean')return null;
 const clockValue=(value:unknown):string|null|undefined=>{
  if(value===null)return null;
  if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(?::00(?:\.0+)?)?$/.test(value))return undefined;
  const clock=value.slice(0,5);return validReminderTime(clock)?clock:undefined;
 };
 const taskClock=clockValue(task.schedule_time),occClock=clockValue(occ.planned_clock),at=occ.scheduled_at;
 if(taskClock===undefined||occClock===undefined||!(at===null||typeof at==='string'&&Number.isFinite(Date.parse(at))&&/T/.test(at)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(at)))return null;
 return {read,detail:{effort:task.effort,important:task.important,minutes:task.duration_min,clock:kind==='routine'?occClock:occ.clock_override?occClock:occClock??taskClock,at}};
}
export function projectTaskCandidateStillMatches(candidate:SavedTaskRow,read:ProjectTaskRead,owner:string):boolean{
 const expected=projectTaskLinkFromRow(candidate,owner),current=read.current;
 return !!expected&&JSON.stringify(expected)===JSON.stringify(read.link)&&!!current&&
   current.title===candidate.title&&current.day===candidate.day&&current.status===candidate.status&&current.archived===candidate.archived;
}
/** A card write must match its full current original; unlinking never
 * writes to Agenda, and completed cards cannot acquire new work links. */
export function applyProjectTaskLinkChange(cards:ProjectCard[],original:ProjectCard,owner:string,link:ProjectTaskLink,action:'add'|'remove'):
 {cards:ProjectCard[]}|{error:string}{
 const found=cards.filter(card=>card.id===original.id);
 if(found.length!==1||JSON.stringify(found[0])!==JSON.stringify(original)||original.archived)return {error:'This card changed. Reopen the current card.'};
 const prior=original.taskLinks??[];
 if(!validProjectTaskLinks(prior,owner)||!validProjectTaskLinks([link],owner))return {error:'The saved Agenda references could not be checked.'};
 let next:ProjectTaskLink[];
 if(action==='add'){
  if(original.completed)return {error:'Reopen this card before adding an Agenda task.'};
  next=[...prior,link];
  if(!validProjectTaskLinks(next,owner))return {error:'That task is already linked or the card has 12 task links.'};
 }else{
  if(!prior.some(row=>JSON.stringify(row)===JSON.stringify(link)))return {error:'This Agenda reference changed.'};
  next=prior.filter(row=>row.occurrenceId!==link.occurrenceId);
 }
 return {cards:cards.map(card=>card.id===original.id?{...card,taskLinks:next}:card)};
}

export type ProjectTaskCardChoice={id:string;title:string;kind:'exam'|'project';label:string};
/** Inverse projection is identity-only. Two tasks with the same wording,
 * or a carried-forward replacement, are never treated as the same task. */
export function projectCardsForAgendaTask(cards:readonly ProjectCard[],owner:string,task:{id:string;task_id:string;kind?:string}):ProjectTaskCardChoice[]{
 if(task.kind!=='one_off'||!isId(task.id)||!isId(task.task_id)||!owner)return [];
 const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 const matched=cards.filter(card=>counts.get(card.id)===1&&!card.archived&&!!card.title.trim()&&validProjectTaskLinks(card.taskLinks??[],owner)&&(card.taskLinks??[]).some(link=>link.occurrenceId===task.id&&link.taskId===task.task_id))
  .sort((a,b)=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 return matched.map((card,index)=>({id:card.id,title:card.title,kind:card.kind,label:card.title+' · '+(card.kind==='exam'?'Exam':'Project')+' · card '+(index+1)}));
}
