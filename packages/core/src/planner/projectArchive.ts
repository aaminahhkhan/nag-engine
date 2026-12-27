import {validProjectDate,type ProjectCard,type ProjectArchive} from './projects';
import {validLifeQuestTimezone} from './onboarding';

/** The same private owner-local card record is retained. Archiving is not
 * completion, deletion, a separate plan, or an award. */
export function validProjectArchive(value:unknown):value is ProjectArchive{
 if(!value||typeof value!=='object')return false;
 const v=value as Record<string,unknown>;
 return Object.keys(v).length===2&&typeof v.day==='string'&&validProjectDate(v.day)&&typeof v.zone==='string'&&validLifeQuestTimezone(v.zone);
}
export function projectArchiveSummary(card:ProjectCard){
 const sessions=card.studyPlan?.sessions??[];
 return {studyDone:sessions.filter(s=>s.complete).length,studyOpen:sessions.filter(s=>!s.complete).length,
  linkedOpen:sessions.filter(s=>!s.complete&&s.onAgenda===true).length,
  clocks:sessions.filter(s=>!s.complete&&!!(s.plannedTime||s.reminderTime)).length,
  alerts:sessions.filter(s=>!s.complete&&!!s.reminderTime).length,
  notes:card.progress.length,chapters:card.chapters?.length??0,recall:card.revisionQuestions?.length??0,steps:card.learningPath?.length??0,references:card.references?.length??0,hasFile:!!card.fileEvidence};
}
/** Exact reviewed transition. Restore leaves pending dates, topics, minutes and
 * Agenda links intact, but explicitly removes old pending clocks/alerts rather
 * than quietly reinstating possibly conflicting commitments. Completed and
 * other historical evidence remains byte-for-byte the same. */
export function applyProjectArchiveChange(cards:readonly ProjectCard[],expected:ProjectCard,action:'archive'|'restore',scope:ProjectArchive):{cards:ProjectCard[]}|{error:string}{
 if(!validProjectArchive(scope))return {error:'The profile calendar is unavailable. Open a fresh review.'};
 const matches=cards.filter(c=>c.id===expected.id);
 if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(expected))return {error:'This saved card changed. Cancel and open a new review.'};
 const card=matches[0];
 if(card.focusSession)return {error:'Log or discard the focus session before archiving this card.'};
 if(action==='archive'){
  if(card.archived)return {error:'This card is already archived.'};
  return {cards:cards.map(c=>c.id===card.id?{...card,archived:{...scope}}:c)};
 }
 if(!validProjectArchive(card.archived))return {error:'This card is not archived.'};
 const {archived:_archived,...rest}=card;
 const restored=card.studyPlan?{...rest,studyPlan:{...card.studyPlan,sessions:card.studyPlan.sessions.map(s=>
  s.complete?s: s.plannedTime||s.reminderTime?{...s,plannedTime:null,reminderTime:null}:s)}}:rest;
 return {cards:cards.map(c=>c.id===card.id?restored:c)};
}
/** Existing planner writers see only non-archived cards. Merge their result
 * back into the same document, retaining every archive and the original order
 * of all surviving IDs. Reject a colliding ID rather than resurrecting data. */
export function mergeActiveProjectCards(all:readonly ProjectCard[],active:readonly ProjectCard[]):ProjectCard[]{
 const ids=new Set<string>(),byId=new Map<string,ProjectCard>();
 for(const c of active){if(!c.id||c.archived||ids.has(c.id))throw Error('Invalid active card change');ids.add(c.id);byId.set(c.id,c);}
 const result:ProjectCard[]=[];
 for(const c of all){
  if(c.archived){if(ids.has(c.id))throw Error('Archived card identity collision');result.push(c);}
  else if(byId.has(c.id)){result.push(byId.get(c.id)!);byId.delete(c.id);}
 }
 result.push(...byId.values());return result;
}

export type ChatArchiveRequest={action:'browse'|'archive'|'restore';kind:'exam'|'project'|'all';title?:string};
export type ChatArchiveIntent={kind:'review';request:ChatArchiveRequest}|{kind:'clarify'};
const archiveName=(value:string)=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase();
const archiveKind=(noun:string):ChatArchiveRequest['kind']=>noun.toLowerCase().startsWith('exam')?'exam':noun.toLowerCase().startsWith('project')?'project':'all';
/** Explicit local card commands only. "yes", general requests to rest, and
 * other uses of restore do not select or mutate a saved card. */
export function parseChatArchive(text:string):ChatArchiveIntent|null{
 const message=text.trim();
 if(!message||/[\r\n;]/.test(message))return /^(?:please\s+)?(?:archive|restore|(?:show|list|view|open)\s+(?:my\s+)?archived)\b/i.test(message)?{kind:'clarify'}:null;
 const clean=message.replace(/[.!?]+$/,'').trim();
 const list=/^(?:please )?(?:show|list|view|open) (?:me )?(?:my |the )?archived (cards|exams|projects|work)$/i.exec(clean);
 if(list)return {kind:'review',request:{action:'browse',kind:archiveKind(list[1])}};
 const question=/^what archived (cards|exams|projects) do i have$/i.exec(clean);
 if(question)return {kind:'review',request:{action:'browse',kind:archiveKind(question[1])}};
 if(/^(?:please )?(?:archive|restore) (?:all|every) (?:my |the )?(?:archived )?(?:cards?|exams?|projects?)$/i.test(clean))return {kind:'clarify'};
 const named=/^(?:please )?(archive|restore|show|view|open) (?:me )?(?:my |the )?(archived )?(exam|project|card)(?::\s*|\s+)(.+)$/i.exec(clean);
 if(named){
  const action=named[1].toLowerCase(),archived=!!named[2];
  if((action==='show'||action==='view'||action==='open')&&!archived)return null;
  if(action==='archive'&&archived)return {kind:'clarify'};
  const title=named[4].trim().replace(/^["“](.*)["”]$/,'$1').trim();
  if(!title||title.length>100||/[\r\n;\u0000-\u001f]/.test(title))return {kind:'clarify'};
  return {kind:'review',request:{action:action==='archive'?'archive':action==='restore'?'restore':'browse',kind:archiveKind(named[3]),title}};
 }
 return /^(?:please )?(?:(?:archive|restore)(?: (?:my |the )?(?:archived )?(?:card|cards|exam|exams|project|projects))?|(?:show|view|list|open) (?:me )?(?:my |the )?archived(?: cards?| exams?| projects?)?)$/i.test(clean)?{kind:'clarify'}:null;
}
export function chatArchiveMatches(cards:readonly ProjectCard[],request:ChatArchiveRequest):ProjectCard[]{
 if(!['archive','restore','browse'].includes(request.action)||!['all','exam','project'].includes(request.kind)||request.action!=='browse'&&!request.title?.trim())return [];
 const counts=new Map<string,number>();for(const c of cards)counts.set(c.id,(counts.get(c.id)??0)+1);
 return cards.filter(c=>!!c.id&&counts.get(c.id)===1&&(request.kind==='all'||c.kind===request.kind)&&
  (request.action==='archive'?c.archived===undefined:validProjectArchive(c.archived))&&
  (request.title===undefined||archiveName(c.title)===archiveName(request.title))).sort((a,b)=>
   (b.archived?.day??'').localeCompare(a.archived?.day??'')||Number(!a.dueDate)-Number(!b.dueDate)||a.dueDate.localeCompare(b.dueDate)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
export type ChatArchiveSeed={owner:string;day:string;zone:string;original:ProjectCard;action:'archive'|'restore'};
/** A navigation draft; the actual reviewed transition still owns the write.
 * Neither the typed request nor opening the editor alters a card. */
export function verifyChatArchiveSeed(seed:ChatArchiveSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!seed||!seed.original||!owner||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectArchive({day,zone})||!['archive','restore'].includes(seed.action))return false;
 const matches=cards.filter(c=>c.id===seed.original.id);
 return matches.length===1&&JSON.stringify(matches[0])===JSON.stringify(seed.original)&&!matches[0].focusSession&&
  (seed.action==='archive'?matches[0].archived===undefined:validProjectArchive(matches[0].archived));
}
