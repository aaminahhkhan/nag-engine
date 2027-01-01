import {chapterSubjectKey} from './chapterIdentity';
import {validProjectDate,type ProjectCard} from './projects';
import {chapterStudySummary,latestRevisionEvidence,validExamChapter,validRevisionQuestion,revisionDue,type ChapterConfidence} from './revisionPlan';

export type ChapterPracticeRequest={exam?:string};
export function parseChapterPracticeRequest(raw:string):ChapterPracticeRequest|null{
 const text=raw.trim().replace(/[?.!]$/,'').trim();
 const match=/^(?:which (?:saved )?(?:chapters|topics) (?:should I practi[cs]e|need practi[cs]e|need revision)|show (?:my )?chapter practice evidence)(?:\s+for\s+(?:my\s+)?exam\s*:?\s+(.+))?$/i.exec(text);
 if(!match)return null;
 const name=match[1]?.trim();
 return name&&name.length<=100&&!/[\r\n|;]/.test(name)?{exam:name}:name?null:{};
}
export type ChapterPracticeRow={
 cardId:string;chapterId:string;cardTitle:string;subject:string;title:string;deadline:string;
 confidence?:ChapterConfidence;reviewed:boolean;remaining:number;studied:number;questions:number|null;due:number|null;
 results:{recalled:number;missed:number;withoutMatch:number}|null;signal:boolean;ordinal:number;
};
export type ChapterPracticeEvidence={rows:ChapterPracticeRow[];unverifiedCards:number;matchedExams:number;signals:number};
/** One latest-attempt pass per card, not one per chapter. The rows are in
 * saved order, not a predicted mastery ranking. Unlinked questions are not
 * assigned to a chapter. A confidence label is explicitly self-reported. */
export function chapterPracticeEvidence(cards:readonly ProjectCard[],request:ChapterPracticeRequest,day:string):ChapterPracticeEvidence|null{
 if(!validProjectDate(day))return null;
 const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 let unverifiedCards=0,matchedExams=0;const rows:ChapterPracticeRow[]=[];
 for(const card of cards){
  if(card.kind!=='exam'||card.archived||card.completed||request.exam&&chapterSubjectKey(card.title)!==chapterSubjectKey(request.exam))continue;
  if(!card.id||counts.get(card.id)!==1){unverifiedCards++;continue;}
  matchedExams++;
  const chapters=card.chapters??[],questions=card.revisionQuestions??[];
  if(!Array.isArray(chapters)||!chapters.every(validExamChapter)||new Set(chapters.map(c=>c.id)).size!==chapters.length){unverifiedCards++;continue;}
  const questionsValid=Array.isArray(questions)&&questions.every(q=>validRevisionQuestion(q)&&(!q.schedule||q.schedule.lastReviewedOn<=day))&&new Set(questions.map(q=>q.id)).size===questions.length;
  const latest=questionsValid?latestRevisionEvidence(questions,card.progress,day):null;
  const byChapter=new Map<string,typeof questions>();if(questionsValid)for(const q of questions){if(!q.chapterId)continue;const list=byChapter.get(q.chapterId)??[];list.push(q);byChapter.set(q.chapterId,list);}
  // Minutes are study evidence, not question mastery. No guessing a
  // missing duration; chapterStudySummary is the existing source of truth.
  const studyOnly={...card,revisionQuestions:[]};
  for(const c of chapters){
   const linked=byChapter.get(c.id)??[],summary=chapterStudySummary(studyOnly,c,day);
   const due=questionsValid?linked.filter(q=>revisionDue(q,day)).length:null;
   let results:ChapterPracticeRow['results']=null;
   if(latest){let recalled=0,missed=0,withoutMatch=0;for(const q of linked){const result=latest.get(q.id);if(result===true)recalled++;else if(result===false)missed++;else withoutMatch++;}results={recalled,missed,withoutMatch};}
   rows.push({cardId:card.id,chapterId:c.id,cardTitle:card.title,subject:c.subject,title:c.title,deadline:card.dueDate,confidence:c.confidence,reviewed:c.status==='reviewed',remaining:c.status==='reviewed'?0:summary.remaining,studied:summary.studied,questions:questionsValid?linked.length:null,due,results,signal:(due??0)>0||(results?.missed??0)>0||c.confidence==='low',ordinal:rows.length+1});
  }
 }
 return {rows,unverifiedCards,matchedExams,signals:rows.filter(row=>row.signal).length};
}
