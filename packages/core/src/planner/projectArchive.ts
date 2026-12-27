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
