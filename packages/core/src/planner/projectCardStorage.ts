import {validProjectTaskLinks} from './projectTaskLinks';
import {validProjectAchievementLinks} from './projectAchievementLinks';
import type {ProjectCard} from './projects';
import {validProjectDate} from './projects';
import {validProjectArchive} from './projectArchive';
import {validLearningPath} from './learningPath';
import {validProjectReferences} from './projectReferences';
import {isFocusSession,validFocusLogRecord} from './focusSession';
import {restoreFileEvidence} from './fileEvidence';
import {validProgressNoteProvenance} from './projectProgress';
import {validReminderTime} from '../notifications/studyReminders';
import {validExamChapter,validChapterStudyMethod,validRevisionQuestion,validRevisionRound,validPausedRevision} from './revisionPlan';
import {validChapterImport} from './chatSyllabus';

export type DamagedProjectRow={position:number;reason:'invalid'|'duplicate'};
export type ProjectCardRecoveryReview={raw:string;cards:ProjectCard[];rejected:DamagedProjectRow[];total:number};
export type ProjectCardDocumentResult=
 |{kind:'valid';cards:ProjectCard[]}
 |{kind:'recoverable';review:ProjectCardRecoveryReview}
 |{kind:'unreadable';reason:'invalid_document'|'no_readable_cards'};

function checkStudyDetails(card: ProjectCard,ownerId:string) {
  if(card.important!==undefined&&typeof card.important!=='boolean')return false;
  if(card.checkInOn!==undefined&&(typeof card.checkInOn!=='string'||card.checkInOn!==''&&!validProjectDate(card.checkInOn)))return false;
  if(card.pausedRevision!==undefined&&(!validPausedRevision(card.pausedRevision)||card.pausedRevision.ownerId!==ownerId||card.pausedRevision.cardId!==card.id))return false;
  if(card.references!==undefined&&!validProjectReferences(card.references))return false;
  if(card.taskLinks!==undefined&&!validProjectTaskLinks(card.taskLinks,ownerId))return false;
  if(card.achievementLinks!==undefined&&!validProjectAchievementLinks(card.achievementLinks,ownerId))return false;
  if(card.learningPath!==undefined&&(!validLearningPath(card.learningPath)||card.kind!=='project'&&card.learningPath.length>0))return false;
  const unique=(items:readonly {id:string}[])=>new Set(items.map(i=>i.id)).size===items.length;
  if(card.chapters!==undefined && (!Array.isArray(card.chapters)||!card.chapters.every(validExamChapter)||!unique(card.chapters)))return false;
  if(card.syllabusImports!==undefined&&(!Array.isArray(card.syllabusImports)||!card.syllabusImports.every(r=>validChapterImport(r)&&r.targetId===card.id)||!unique(card.syllabusImports)))return false;
  const chapters=new Set((card.chapters??[]).map(c=>c.id));
  if(card.revisionQuestions!==undefined && (!Array.isArray(card.revisionQuestions)||!card.revisionQuestions.every(validRevisionQuestion)||
    !unique(card.revisionQuestions)||card.revisionQuestions.some(q=>q.chapterId!==undefined&&!chapters.has(q.chapterId))))return false;
  if(card.studyPlan && (!Number.isInteger(card.studyPlan.targetMinutes)||card.studyPlan.targetMinutes<0||card.studyPlan.targetMinutes>2400||
    !unique(card.studyPlan.sessions)||card.studyPlan.sessions.some(s=>typeof s.id!=='string'||!s.id||typeof s.topic!=='string'||s.topic.length>100||
      typeof s.complete!=='boolean'||s.minutes<1||s.minutes>240||
      (s.completedOn!==undefined&&(typeof s.completedOn!=='string'||!validProjectDate(s.completedOn)))||
      (s.chapterId!==undefined&&!chapters.has(s.chapterId))||(s.studyMethod!==undefined&&!validChapterStudyMethod(s.studyMethod)))))return false;
  return card.progress.every(p=>p && typeof p.id==='string' && !!p.id && typeof p.date==='string' && validProjectDate(p.date) &&
    typeof p.note==='string' && validProgressNoteProvenance(p) && (p.revisionRound===undefined||validRevisionRound(p.revisionRound)&&p.id===p.revisionRound.id&&p.date===p.revisionRound.day) && (p.focusLog===undefined||validFocusLogRecord(p.focusLog))) && unique(card.progress);
}

function readableCard(value:unknown,ownerId:string):ProjectCard|null {
 try{
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const card=value as ProjectCard;
  if(typeof card.id!=='string'||!card.id.trim()||typeof card.title!=='string'||!card.title.trim()||
     typeof card.dueDate!=='string'||!['exam','project'].includes(card.kind)||
     (card.nextStep!==undefined&&typeof card.nextStep!=='string')||
     (card.completed!==undefined&&typeof card.completed!=='boolean')||!Array.isArray(card.progress))return null;
  if(card.studyPlan!==undefined&&(!card.studyPlan||!Number.isInteger(card.studyPlan.targetMinutes)||
     !Array.isArray(card.studyPlan.sessions)||card.studyPlan.sessions.some(item=>!item||typeof item.day!=='string'||!validProjectDate(item.day)||!Number.isInteger(item.minutes)||
     (item.onAgenda!==undefined&&typeof item.onAgenda!=='boolean')||
     (item.plannedTime!=null&&(typeof item.plannedTime!=='string'||!validReminderTime(item.plannedTime)))||
     (item.plannedTime&&item.reminderTime&&item.plannedTime!==item.reminderTime)||
     (item.reminderTime!=null&&(typeof item.reminderTime!=='string'||!validReminderTime(item.reminderTime))))))return null;
  if(!checkStudyDetails(card,ownerId)||card.archived!==undefined&&(!validProjectArchive(card.archived)||!!card.focusSession))return null;
  if(card.focusSession!=null&&!isFocusSession(card.focusSession))return null;
  const evidence=restoreFileEvidence(card.fileEvidence);
  if(card.fileEvidence!=null&&!evidence)return null;
  // The only legacy defaults are the optional next step and no attached
  // session/clue. Do not infer missing dates, progress, kind or identity.
  return {...card,nextStep:card.nextStep??'',fileEvidence:evidence,focusSession:isFocusSession(card.focusSession)?card.focusSession:undefined};
 }catch{return null;}
}

/** Analyze complete exact storage bytes. Never parse fragments or choose one
 * of two colliding IDs. Every readable record remains independently intact. */
export function inspectProjectCardDocument(raw:string|null,ownerId:string):ProjectCardDocumentResult{
 if(raw===null)return {kind:'valid',cards:[]};
 let parsed:unknown;
 try{parsed=JSON.parse(raw);}catch{return {kind:'unreadable',reason:'invalid_document'};}
 if(!Array.isArray(parsed))return {kind:'unreadable',reason:'invalid_document'};
 const counts=new Map<string,number>();
 for(const row of parsed)if(row&&typeof row==='object'&&typeof row.id==='string')counts.set(row.id,(counts.get(row.id)??0)+1);
 const cards:ProjectCard[]=[],rejected:DamagedProjectRow[]=[];
 for(let i=0;i<parsed.length;i++){
  const row=parsed[i],duplicate=!!row&&typeof row==='object'&&typeof row.id==='string'&&(counts.get(row.id)??0)>1;
  if(duplicate){rejected.push({position:i+1,reason:'duplicate'});continue;}
  const card=readableCard(row,ownerId);
  if(card)cards.push(card);else rejected.push({position:i+1,reason:'invalid'});
 }
 if(!rejected.length)return {kind:'valid',cards};
 if(!cards.length)return {kind:'unreadable',reason:'no_readable_cards'};
 return {kind:'recoverable',review:{raw,cards,rejected,total:parsed.length}};
}
