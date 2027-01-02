import {chapterSubjectKey} from './chapterIdentity';
import {parseChatChapterPlan,type ChapterPlanIntent,type ChapterSelection,matchRequestedChapters} from './chatChapterPlan';
import {validProjectDate,type ProjectCard,type RevisionQuestion} from './projects';
import {applyRevisionRound,reviewedRevisionSet,validExamChapter,validRevisionQuestion,validRevisionRound,type ExamChapter,type RevisionRound} from './revisionPlan';

/** Explicit local authored recall, never an optional-model request. */
export function parseChatNamedRecall(raw:string):ChapterPlanIntent|null{
 const prefix=/^(?:please\s+)?(?:quiz me on|test me on|practi[cs]e recall on)\s+(.+)$/i.exec(raw.trim());
 if(!prefix)return null;
 const body=prefix[1].trim();
 if(/^(?:chapters?|topics?)\b/i.test(body)){
  const result=parseChatChapterPlan('Study '+body);
  if(result&&result.kind!=='clarify')return result;
  // A single plain topic can be matched by its exact saved name.
  if(/^chapters?\b/i.test(body))return {kind:'clarify'};
 }
 const name=body.replace(/^topics?\s+/i,'').replace(/^["“]([^"“”]+)["”]$/,'$1').trim();
 if(!name||name.length>100||/[\r\n|;"]/.test(name)||/[“”]/.test(name))return {kind:'clarify'};
 return {kind:'choose',chapters:{titles:[name]}};
}
export type NamedRecallSeed={kind:'named';owner:string;day:string;zone:string;original:ProjectCard;syllabusChapters:ExamChapter[];questions:RevisionQuestion[]};
function seedFor(card:ProjectCard,chapters:ExamChapter[],owner:string,day:string,zone:string):NamedRecallSeed|null{
 const questions=card.revisionQuestions??[],all=card.chapters??[];
 if(!owner||!zone||!validProjectDate(day)||card.kind!=='exam'||card.archived||card.completed||
 !all.every(validExamChapter)||new Set(all.map(c=>c.id)).size!==all.length||
 !questions.every(q=>validRevisionQuestion(q)&&(!q.schedule||q.schedule.lastReviewedOn<=day))||new Set(questions.map(q=>q.id)).size!==questions.length||
 !chapters.length||new Set(chapters.map(c=>chapterSubjectKey(c.subject))).size!==1||new Set(chapters.map(c=>c.id)).size!==chapters.length||chapters.some(c=>!all.some(a=>JSON.stringify(a)===JSON.stringify(c))))return null;
 const ids=new Set(chapters.map(c=>c.id));
 return {kind:'named',owner,day,zone,original:card,syllabusChapters:chapters.map(c=>({...c})),questions:questions.filter(q=>!!q.chapterId&&ids.has(q.chapterId))};
}
export function namedRecallChoices(cards:readonly ProjectCard[],intent:Exclude<ChapterPlanIntent,{kind:'clarify'}>,owner:string,day:string,zone:string):NamedRecallSeed[]{
 const selection:ChapterSelection=intent.kind==='choose'?intent.chapters:intent.request.chapters;
 const out:NamedRecallSeed[]=[];
 for(const card of cards){
  if(card.kind!=='exam'||card.completed||card.archived||cards.filter(c=>c.id===card.id).length!==1||intent.kind==='review'&&chapterSubjectKey(card.title)!==chapterSubjectKey(intent.request.exam))continue;
  const subjects=new Map<string,string>();for(const c of card.chapters??[])subjects.set(chapterSubjectKey(c.subject),c.subject);
  for(const subject of subjects.values()){
   if(intent.kind==='review'&&chapterSubjectKey(subject)!==chapterSubjectKey(intent.request.subject))continue;
   const chapters=matchRequestedChapters(card,subject,selection);
   const seed=chapters&&seedFor(card,chapters,owner,day,zone);
   if(seed)out.push(seed);
  }
 }
 return out;
}
/** A deliberate exact chapter row may open the same ordinary practice. */
export function makeNamedRecallSeedForChapter(cards:readonly ProjectCard[],cardId:string,chapterId:string,owner:string,day:string,zone:string):NamedRecallSeed|null{
 const matches=cards.filter(c=>c.id===cardId);if(matches.length!==1)return null;
 const chapters=(matches[0].chapters??[]).filter(c=>c.id===chapterId);
 return chapters.length===1?seedFor(matches[0],chapters,owner,day,zone):null;
}
export function verifyNamedRecallSeed(seed:NamedRecallSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):NamedRecallSeed|null{
 if(!seed||seed.kind!=='named'||seed.owner!==owner||seed.day!==day||seed.zone!==zone)return null;
 const matches=cards.filter(c=>c.id===seed.original.id);if(matches.length!==1)return null;
 const current=seedFor(matches[0],seed.syllabusChapters,owner,day,zone);
 return current&&JSON.stringify(current)===JSON.stringify(seed)?current:null;
}
export function applyNamedRecallRound(cards:ProjectCard[],seed:NamedRecallSeed,round:RevisionRound,owner:string,day:string,zone:string):{cards:ProjectCard[];seed:NamedRecallSeed}|{error:string}{
 const exact=verifyNamedRecallSeed(seed,owner,day,zone,cards);
 if(!exact||!validRevisionRound(round)||!reviewedRevisionSet(exact.questions,round.answers.map(a=>a.question)))return {error:'The saved chapter or recall questions changed. Ask X for a fresh review.'};
 const result=applyRevisionRound(exact.original,round,day,zone);if('error'in result)return result;
 const next=seedFor(result.card,exact.syllabusChapters,owner,day,zone);
 return next?{cards:cards.map(c=>c.id===exact.original.id?result.card:c),seed:next}:{error:'The updated recall review could not be verified.'};
}
