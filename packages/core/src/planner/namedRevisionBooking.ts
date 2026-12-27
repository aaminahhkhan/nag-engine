import {CHAT_CLOCK_SOURCE,CHAT_DAY_SOURCE,normalizeChatClockRange,resolveChatTaskDay} from './chatTimeWords';
import {addChapterSession,revisionDue,validExamChapter,validRevisionQuestion,type ExamChapter} from './revisionPlan';
import {studySlotDay,proposeStudySlots,type StudySlot,type StudySlotSnapshot,type StudySlotWindow,type StudySlotProposal} from './studySlots';
import {validProjectDate,type ProjectCard} from './projects';
import type {NamedStudyBlock} from './taskMove';

export type NamedRevisionRequest={exam:string;chapter:string;targetDay:string;window:StudySlotWindow;minutes:number|null};
export type NamedRevisionSeed={owner:string;day:string;zone:string;original:ProjectCard;chapter:ExamChapter;targetDay:string;minutes:number;due:number;sessionId:string};
const titleKey=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const nameSource='(?:"([^"]+)"|“([^”]+)”|([^"“”]+?))';
const pattern=new RegExp('^'+nameSource+' chapter '+nameSource+' ('+CHAT_DAY_SOURCE+') from ('+CHAT_CLOCK_SOURCE+') to ('+CHAT_CLOCK_SOURCE+')(?: for (\\d{1,3}) (?:min(?:ute)?s?))?$','i');
export function namedRevisionIntent(message:string,today:string):{kind:'review';request:NamedRevisionRequest}|{kind:'clarify'}|null{
 const prefix=/^(?:please )?(?:plan|schedule|book) (?:my )?revision(?:\s+for)?\b/i.exec(message.trim());
 if(!prefix)return null;
 // Do not route generic "plan revision" to a fabricated task or model.
 const rest=message.trim().slice(prefix[0].length).trim().replace(/[.!?]+$/,'');
 if(/[\r\n;]/.test(message))return {kind:'clarify'};
 const m=pattern.exec(rest);if(!m)return {kind:'clarify'};
 const exam=(m[1]??m[2]??m[3]).trim(),chapter=(m[4]??m[5]??m[6]).trim(),targetDay=resolveChatTaskDay(m[7],today),window=normalizeChatClockRange(m[8],m[9]),minutes=m[10]?Number(m[10]):null;
 if(!exam||exam.length>100||!chapter||chapter.length>165||!targetDay||!window||!studySlotDay(today,6)||targetDay<today||targetDay>studySlotDay(today,6)!||minutes!==null&&(!Number.isInteger(minutes)||minutes<1||minutes>240))return {kind:'clarify'};
 return {kind:'review',request:{exam,chapter,targetDay,window,minutes}};
}
type Resolved={card:ProjectCard;chapter:ExamChapter;minutes:number;due:number};
export function resolveNamedRevision(cards:readonly ProjectCard[],request:NamedRevisionRequest,today:string):Resolved|{error:string}{
 if(!validProjectDate(request.targetDay)||!studySlotDay(today,6)||request.targetDay<today||request.targetDay>studySlotDay(today,6)!)return {error:'Choose an exact day within the next seven days.'};
 const matches=cards.filter(c=>c.kind==='exam'&&!c.archived&&!c.completed&&titleKey(c.title)===titleKey(request.exam));
 if(matches.length!==1)return {error:matches.length?'More than one active exam has that exact name. Open Cards to choose the exam first.':'I couldn’t find that exact active exam. Check the saved name.'};
 const card=matches[0];
 const chapters=(card.chapters??[]).filter(c=>validExamChapter(c)&&(titleKey(c.title)===titleKey(request.chapter)||titleKey(c.subject+' / '+c.title)===titleKey(request.chapter)));
 if(chapters.length!==1)return {error:chapters.length?'More than one chapter matches. Include its subject, like “Networking / Subnetting”.':'I couldn’t find that exact saved chapter.'};
 const chapter=chapters[0];
 if((card.chapters??[]).filter(c=>c.id===chapter.id).length!==1||card.dueDate&&!validProjectDate(card.dueDate))return {error:'The saved exam or chapter needs review before planning.'};
 if(card.dueDate&&request.targetDay>card.dueDate)return {error:'Choose a study date on or before the exam date.'};
 const questions=(card.revisionQuestions??[]).filter(q=>q.chapterId===chapter.id);
 if(!questions.every(q=>validRevisionQuestion(q)&&(!q.schedule||q.schedule.lastReviewedOn<=today))||new Set(questions.map(q=>q.id)).size!==questions.length)return {error:'The saved recall questions need review before planning.'};
 const due=questions.filter(q=>revisionDue(q,request.targetDay)).length;
 if(!due)return {error:'No saved recall questions for this chapter are due on that date. You can choose a different day or practise early from Cards.'};
 if(card.studyPlan?.sessions.some(s=>s.chapterId===chapter.id&&s.day===request.targetDay))return {error:'This chapter already has a saved study block on that date. Open Study to review it instead.'};
 const minutes=request.minutes??chapter.estimatedMinutes;
 if(!Number.isSafeInteger(minutes)||minutes<1||minutes>240)return {error:'Choose an explicit revision duration of 1–240 minutes.'};
 return {card,chapter,minutes,due};
}
export function makeNamedRevisionSeed(resolved:Resolved,owner:string,day:string,zone:string,targetDay:string,sessionId:string):NamedRevisionSeed{
 return {owner,day,zone,original:resolved.card,chapter:resolved.chapter,targetDay,minutes:resolved.minutes,due:resolved.due,sessionId};
}
/** Recheck exact local source card, chapter, due queue and proposed identity.
 * Nothing in this lane is allowed to grade a question or check off study. */
export function verifyNamedRevisionSeed(seed:NamedRevisionSeed,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!owner||!zone||!validProjectDate(seed.targetDay)||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!seed.sessionId||!studySlotDay(day,6)||seed.targetDay<day||seed.targetDay>studySlotDay(day,6)!)return false;
 const matches=cards.filter(c=>c.id===seed.original.id);
 if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(seed.original)||cards.some(c=>c.studyPlan?.sessions.some(s=>s.id===seed.sessionId)))return false;
 const checked=resolveNamedRevision(cards,{exam:seed.original.title,chapter:seed.chapter.subject+' / '+seed.chapter.title,targetDay:seed.targetDay,minutes:seed.minutes,window:{start:'00:00',end:'00:01'}},day);
 return !('error'in checked)&&checked.card.id===seed.original.id&&checked.chapter.id===seed.chapter.id&&JSON.stringify(checked.chapter)===JSON.stringify(seed.chapter)&&checked.due===seed.due;
}
function augmented(cards:readonly ProjectCard[],seed:NamedRevisionSeed):ProjectCard[]|null{
 if(!verifyNamedRevisionSeed(seed,seed.owner,seed.day,seed.zone,cards))return null;
 const result=addChapterSession(seed.original,seed.chapter.id,seed.sessionId,seed.targetDay,String(seed.minutes),seed.day);
 if('error'in result)return null;
 // A revision booking is explicitly active recall; it does not change the
 // chapter's general study method or the existing study/recall history.
 const card={...result.card,studyPlan:{...result.card.studyPlan!,sessions:result.card.studyPlan!.sessions.map(s=>s.id===seed.sessionId?{...s,studyMethod:'recall' as const}:s)}};
 return cards.map(c=>c.id===card.id?card:c);
}
export function proposeNamedRevision(cards:readonly ProjectCard[],snapshot:StudySlotSnapshot,window:StudySlotWindow,blocks:readonly NamedStudyBlock[],now:Date,seed:NamedRevisionSeed):StudySlotProposal{
 if(snapshot.day!==seed.targetDay||snapshot.zone!==seed.zone||(snapshot.today??snapshot.day)!==seed.day)return {error:'The revision date or calendar changed. Ask X again.'};
 const items=augmented(cards,seed);if(!items)return {error:'The saved exam, chapter or recall questions changed. Ask X again. Nothing was added.'};
 // Prior timed reservations remain in the existing scheduler. Only the
 // virtual, unsaved selected revision block may be offered.
 const projected=items.map(c=>!c.studyPlan?c:{...c,studyPlan:{...c.studyPlan,sessions:c.studyPlan.sessions.map(s=>s.id===seed.sessionId||s.plannedTime||s.reminderTime?s:{...s,onAgenda:false})}});
 return proposeStudySlots(projected,snapshot,window,blocks,now);
}
export function applyNamedRevision(cards:ProjectCard[],snapshot:StudySlotSnapshot,window:StudySlotWindow,blocks:readonly NamedStudyBlock[],now:Date,seed:NamedRevisionSeed,selected:readonly StudySlot[]):ProjectCard[]|null{
 const proposal=proposeNamedRevision(cards,snapshot,window,blocks,now,seed);
 if('error'in proposal||proposal.slots.length!==1||selected.length!==1||JSON.stringify(proposal.slots[0])!==JSON.stringify(selected[0]))return null;
 const items=augmented(cards,seed);if(!items)return null;
 return items.map(c=>c.id!==seed.original.id?c:{...c,studyPlan:{...c.studyPlan!,sessions:c.studyPlan!.sessions.map(s=>s.id===seed.sessionId?{...s,plannedTime:selected[0].time,reminderTime:null}:s)}});
}
