import {validProjectDate,type ProjectCard} from './projects';
import type {SavedTaskQuery,SavedTaskRow} from './chatSavedTaskLookup';

export const MAX_PROJECT_TASK_LINKS=12;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId=(value:unknown):value is string=>typeof value==='string'&&uuid.test(value);
const exactKeys=(value:Record<string,unknown>,keys:readonly string[])=>Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const validTitle=(value:unknown):value is string=>typeof value==='string'&&!!value.trim()&&value.length<=120&&!/[\r\n]/.test(value);
const status=(value:unknown):value is 'pending'|'done'|'skipped'=>value==='pending'||value==='done'||value==='skipped';
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);

export type ProjectTaskLink={owner:string;taskId:string;occurrenceId:string;titleAtLink:string;dayAtLink:string};
export type ProjectTaskRead={link:ProjectTaskLink;current:{title:string;day:string;status:'pending'|'done'|'skipped';archived:boolean}|null};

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
 if(row.kind!=='one_off')return null;
 const candidate:ProjectTaskLink={owner,taskId:row.task_id,occurrenceId:row.id,titleAtLink:row.title,dayAtLink:row.day};
 return validProjectTaskLinks([candidate],owner)?candidate:null;
}
/** Strictly decode the two minimal owner-scoped canonical readbacks.
 * Missing rows are unknown, not a completed task. Reject an unexpected
 * owner, identity, duplicate or malformed result before exposing titles. */
export function readProjectTaskLinks(links:readonly ProjectTaskLink[],owner:string,occurrences:unknown,tasks:unknown):ProjectTaskRead[]|null{
 if(!validProjectTaskLinks(links,owner)||!Array.isArray(occurrences)||!Array.isArray(tasks)||
    occurrences.length>links.length||tasks.length>links.length)return null;
 const expectedTasks=new Map(links.map(link=>[link.taskId,link]));
 const expectedOccurrences=new Map(links.map(link=>[link.occurrenceId,link]));
 const taskRows=new Map<string,{title:string;archived:boolean}>();
 const occurrenceRows=new Map<string,{day:string;status:'pending'|'done'|'skipped'}>();
 for(const row of tasks){
  if(!row||typeof row!=='object'||row.user_id!==owner||!expectedTasks.has(row.id)||taskRows.has(row.id)||
     row.kind!=='one_off'||!validTitle(row.title)||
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
