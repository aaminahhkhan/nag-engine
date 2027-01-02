import {validProjectDate,type ProjectCard} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import type {HomeTaskItem} from '../home/taskOrdering';
import {parseChatTaskStatus,chatTaskStatusMatches} from './chatTaskStatus';
export type ProjectCompletionAction='complete'|'reopen';
export type ChatCardCompletionRequest={title:string;cardKind:'exam'|'project'|'all';action:ProjectCompletionAction};
export type ChatCardCompletionIntent={kind:'review';request:ChatCardCompletionRequest}|{kind:'clarify'};
export type ChatCardCompletionSeed={owner:string;day:string;zone:string;original:ProjectCard;completionAction:ProjectCompletionAction};

const command=/^(?:(?:please\s+)?(mark|complete|reopen|finish)|I\s+(finished|completed))\s+(?:my\s+|the\s+)?(.+)$/i;
const namePrefix=/^(exam|project|card)(?:\s*:\s*|\s+|$)(.*)$/i;
const nameSuffix=/^(.+?)\s+(exam|project|card)$/i;
const taskPrefix=/^(?:task|study session|learning step|chapter)\b/i;
const cleanMessage=(text:string)=>text.trim().replace(/[.!?]+$/,'').trim();
export function isPrivateCardCompletionText(text:string):boolean{
 const clean=cleanMessage(text),matched=command.exec(clean);if(!matched||taskPrefix.test(matched[3]))return false;
 if(namePrefix.test(matched[3]))return true;
 // A bare imperative Mark <title ending in exam/project/card> done is an
 // established Agenda task command (e.g. Mark Future exam done). Require
 // the explicit kind prefix, possessive or “as” before treating that exact
 // title as a whole-card status. Natural first-person finished/reopen
 // suffixes still work and confirmation remains mandatory.
 if(matched[1]?.toLowerCase()==='mark'&&!/^(?:please\s+)?mark\s+(?:my|the)\s+/i.test(clean)&&!/\s+as\s+(?:complete|completed|done)$/i.test(clean))return false;
 return nameSuffix.test(matched[3].replace(/\s+(?:as\s+)?(?:complete|completed|done)$/i,''));
}
const nameKey=(name:string)=>name.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en');
export function parseChatCardCompletion(text:string):ChatCardCompletionIntent|null{
 const clean=text.trim();
 if(!isPrivateCardCompletionText(clean))return null;
 const clarify={kind:'clarify' as const};
 if(clean.length>200||/[\r\n;\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(clean))return clarify;
 const match=command.exec(cleanMessage(clean));if(!match)return clarify;
 const verb=(match[1]??match[2]).toLowerCase();
 let body=match[3].trim();
 if(verb==='mark'){if(!/\s+(?:as\s+)?(?:complete|completed|done)$/i.test(body))return clarify;body=body.replace(/\s+(?:as\s+)?(?:complete|completed|done)$/i,'').trim();}
 const prefix=namePrefix.exec(body),suffix=prefix?null:nameSuffix.exec(body);
 if(!prefix&&!suffix)return clarify;
 const raw=(prefix?.[2]??suffix?.[1]??'').trim(),noun=(prefix?.[1]??suffix?.[2])!.toLowerCase();
 const quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(raw),title=(quoted?.[1]??quoted?.[2]??raw).trim();
 if(!title||title.length>100||!quoted&&(/[“”"]/.test(title)||/\b(?:and then|plus|also|or|all|every)\b/i.test(title)))return clarify;
 return {kind:'review',request:{title,cardKind:noun==='card'?'all':noun as 'exam'|'project',action:verb==='reopen'?'reopen':'complete'}};
}

/** An exact Agenda title can itself begin/end with a card-kind word. The
 * colon form explicitly names a card; the task prefix explicitly names an
 * Agenda item. Otherwise do not choose between two plausible meanings. */
export function cardStatusTaskCollision(text:string,tasks:readonly HomeTaskItem[],day:string):boolean{
 const intent=parseChatCardCompletion(text),match=command.exec(cleanMessage(text));
 if(intent?.kind!=='review'||!match||/^(?:exam|project|card)\s*:/i.test(match[3]))return false;
 const task=parseChatTaskStatus(text);
 return !!task&&chatTaskStatusMatches(tasks,task,day).length>0;
}
export function chatCardCompletionMatches(cards:readonly ProjectCard[],request:ChatCardCompletionRequest):ProjectCard[]|null{
 if(new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 return cards.filter(c=>!c.archived&&(request.cardKind==='all'||c.kind===request.cardKind)&&nameKey(c.title)===nameKey(request.title));
}
export function verifyChatCardCompletionSeed(seed:ChatCardCompletionSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
 if(!seed||!owner||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectDate(day)||!validLifeQuestTimezone(zone)||!['complete','reopen'].includes(seed.completionAction)||!seed.original||new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 const card=cards.find(c=>c.id===seed.original.id);
 return card&&!card.archived&&JSON.stringify(card)===JSON.stringify(seed.original)?card:null;
}
export function projectCompletionSummary(card:ProjectCard){
 const sessions=card.studyPlan?.sessions??[];
 return {studyChecked:sessions.filter(s=>s.complete).length,studyPending:sessions.filter(s=>!s.complete).length,linkedPending:sessions.filter(s=>!s.complete&&s.onAgenda).length,
  pendingClocks:sessions.filter(s=>!s.complete&&!!(s.plannedTime||s.reminderTime)).length,learningPending:card.learningPath?.filter(s=>!s.completedOn).length??0,learningChecked:card.learningPath?.filter(s=>!!s.completedOn).length??0,focus:!!card.focusSession,pausedRecall:!!card.pausedRevision,notes:card.progress.length,
  chapterCount:card.chapters?.length??0,recallCount:card.revisionQuestions?.length??0,references:card.references?.length??0,taskLinks:card.taskLinks?.length??0};
}
export function projectCompletionBlocker(card:ProjectCard,action:ProjectCompletionAction):string|null{
 if(card.archived)return 'Restore the archived card before changing its status.';
 if(!!card.completed===(action==='complete'))return 'That card already has the requested status. Nothing changed.';
 if(action==='complete'){
  if(card.focusSession)return 'Log or discard the focus session before closing this card.';
  if(card.learningPath?.some(step=>!step.completedOn))return 'Finish or remove the remaining learning steps before closing this card.';
  if(card.studyPlan?.sessions.some(session=>!session.complete&&session.onAgenda))return 'Finish or remove the linked study sessions before closing this card.';
 }
 return null;
}
/** Completion is an authored status, not proof, task completion, an archive or
 * an award. Reopening explicitly drops pending clocks rather than reactivating
 * old alarms. Saved dates/topics/links and completed history remain exact. */
export function applyProjectCompletionReview(seed:ChatCardCompletionSeed,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):{cards:ProjectCard[]}|{error:string}{
 const card=verifyChatCardCompletionSeed(seed,owner,day,zone,cards);
 if(!card)return {error:'The saved card or profile calendar changed. Cancel and open a fresh review.'};
 const blocker=projectCompletionBlocker(card,seed.completionAction);if(blocker)return {error:blocker};
 const next:ProjectCard={...card,completed:seed.completionAction==='complete'};
 if(seed.completionAction==='reopen'&&card.studyPlan?.sessions.some(s=>!s.complete&&(s.plannedTime||s.reminderTime)))next.studyPlan={...card.studyPlan,sessions:card.studyPlan.sessions.map(s=>!s.complete&&(s.plannedTime||s.reminderTime)?{...s,plannedTime:null,reminderTime:null}:s)};
 return {cards:cards.map(c=>c.id===card.id?next:c)};
}
