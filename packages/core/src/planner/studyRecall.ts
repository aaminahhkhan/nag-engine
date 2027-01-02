import {validProjectDate,type ProjectCard,type RevisionQuestion} from './projects';
import {validExamChapter,validRevisionQuestion,validRevisionRound,revisionDue,reviewedRevisionSet,applyRevisionRound,type ExamChapter,type RevisionRound} from './revisionPlan';
import type {StudySession,StudySessionRef} from './studyWeek';

export type StudyRecallSeed={owner:string;day:string;zone:string;original:ProjectCard;session:StudySession;chapter:ExamChapter;targetDay:string;questions:RevisionQuestion[]};
/** A booked active-recall block points to its actual authored chapter. It
 * does not select another exam, grade a card, or change the study block. */
export function makeStudyRecallSeed(cards:readonly ProjectCard[],ref:StudySessionRef,owner:string,day:string,zone:string):StudyRecallSeed|null{
 if(!owner||!zone||!validProjectDate(day)||!ref.cardId||!ref.sessionId)return null;
 const matches=cards.filter(c=>c.id===ref.cardId);
 if(matches.length!==1)return null;
 const original=matches[0];
 if(original.kind!=='exam'||original.completed||original.archived)return null;
 const sessions=original.studyPlan?.sessions.filter(s=>s.id===ref.sessionId)??[];
 if(sessions.length!==1)return null;
 const session=sessions[0];
 if(!session.chapterId||session.studyMethod!=='recall'||!session.onAgenda||session.complete||!validProjectDate(session.day))return null;
 const chapters=original.chapters?.filter(c=>c.id===session.chapterId)??[];
 if(chapters.length!==1||!validExamChapter(chapters[0]))return null;
 const chapter=chapters[0],questions=original.revisionQuestions??[];
 if(!questions.every(q=>validRevisionQuestion(q)&&(!q.schedule||q.schedule.lastReviewedOn<=day))||new Set(questions.map(q=>q.id)).size!==questions.length)return null;
 const linked=questions.filter(q=>q.chapterId===chapter.id);
 if(!linked.length)return null;
 // For a future booking show cards due by that booked day, not a guessed
 // recurrence. An overdue booking can review what is due today.
 const targetDay=session.day>day?session.day:day;
 return {owner,day,zone,original,session,chapter,targetDay,questions:linked.filter(q=>revisionDue(q,targetDay))};
}
export function verifyStudyRecallSeed(seed:StudyRecallSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):StudyRecallSeed|null{
 if(!seed||seed.owner!==owner||seed.day!==day||seed.zone!==zone)return null;
 const current=makeStudyRecallSeed(cards,{cardId:seed.original.id,sessionId:seed.session.id},owner,day,zone);
 return current&&JSON.stringify(current)===JSON.stringify(seed)?current:null;
}
/** Only selected questions on this exact chapter may be recorded. The normal
 * recall grading semantics preserve the real current day and early-review dates.
 * The canonical study session and unrelated questions are not modified. */
export function applyStudyRecallRound(cards:ProjectCard[],seed:StudyRecallSeed,round:RevisionRound,owner:string,day:string,zone:string,earlyApproved:boolean):{cards:ProjectCard[];seed:StudyRecallSeed}|{error:string}{
 const exact=verifyStudyRecallSeed(seed,owner,day,zone,cards);
 if(!exact)return {error:'The saved study block or recall questions changed. Reopen it from Agenda.'};
 if(exact.session.day>day&&!earlyApproved)return {error:'Choose early practice explicitly before reviewing future questions.'};
 if(!validRevisionRound(round)||!reviewedRevisionSet(exact.questions,round.answers.map(a=>a.question))||round.answers.some(a=>a.question.chapterId!==exact.chapter.id))
  return {error:'Only the exact saved questions for this chapter can be reviewed.'};
 const result=applyRevisionRound(exact.original,round,day,zone);
 if('error'in result)return result;
 const next=cards.map(c=>c.id===exact.original.id?result.card:c);
 const nextSeed=makeStudyRecallSeed(next,{cardId:exact.original.id,sessionId:exact.session.id},owner,day,zone);
 return nextSeed?{cards:next,seed:nextSeed}:{error:'The updated recall review could not be verified.'};
}
