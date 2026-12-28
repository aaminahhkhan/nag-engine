import {applyReviewedChapter,chapterConfidenceLabels,chapterStudyMethodLabels,validExamChapter,type ChapterConfidence,type ChapterStatus,type ChapterStudyMethod,type ExamChapter} from './revisionPlan';
import {validProjectDate,type ProjectCard} from './projects';

export type ChapterFieldChange={field:'confidence';value:ChapterConfidence|null}|{field:'status';value:ChapterStatus}|{field:'studyMethod';value:ChapterStudyMethod|null};
export type ChapterUpdateRequest={chapter:string;exam?:string;subject?:string;change:ChapterFieldChange};
export type ChapterUpdateChoice={cardId:string;title:string;dueDate:string;chapter:ExamChapter};
export type ChapterUpdateReview={owner:string;day:string;zone:string;request:ChapterUpdateRequest;choices:ChapterUpdateChoice[]};
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const bounded=(s:string,max=100)=>!!s&&s.length<=max&&!/[\r\n;|\u0000]/.test(s);
const statusLabels:Record<ChapterStatus,string>={'not-started':'Not started',learning:'Learning',reviewed:'Reviewed'};
function matchLabel<T extends string>(labels:Record<T,string>,value:string):T|undefined{
 return (Object.keys(labels) as T[]).find(k=>key(labels[k])===key(value)||key(k)===key(value));
}
export function parseChatChapterUpdate(text:string):ChapterUpdateRequest|'clarify'|null{
 const prefix=/^(?:please\s+)?set (?:my )?chapter (confidence|status|(?:study )?method)\b(.*)$/i.exec(text.trim());
 if(!prefix)return null;
 const rest=prefix[2].trim();
 if(!rest.startsWith(':'))return 'clarify';
 const parts=rest.slice(1).split('|').map(s=>s.trim());
 if(parts.length<2||parts.length>4||!parts.every(s=>bounded(s)))return 'clarify';
 const [value,chapter,exam,subject]=parts;
 if(subject&&!bounded(subject,60))return 'clarify';
 let change:ChapterFieldChange;
 if(prefix[1].toLowerCase()==='confidence'){
  const selected=matchLabel(chapterConfidenceLabels,value);if(!selected&&!['clear','not set'].includes(key(value)))return 'clarify';
  change={field:'confidence',value:selected??null};
 }else if(prefix[1].toLowerCase()==='status'){
  const selected=matchLabel(statusLabels,value);if(!selected)return 'clarify';change={field:'status',value:selected};
 }else{
  const selected=matchLabel(chapterStudyMethodLabels,value);if(!selected&&!['clear','not set'].includes(key(value)))return 'clarify';
  change={field:'studyMethod',value:selected??null};
 }
 return {chapter,...(exam?{exam}:{}),...(subject?{subject}:{}),change};
}
function validRequest(r:ChapterUpdateRequest){
 const c=r.change;
 return bounded(r.chapter)&&(!r.exam||bounded(r.exam))&&(!r.subject||bounded(r.subject,60))&&
  (c.field==='confidence'?c.value===null||Object.hasOwn(chapterConfidenceLabels,c.value):c.field==='status'?Object.hasOwn(statusLabels,c.value):c.field==='studyMethod'&&(c.value===null||Object.hasOwn(chapterStudyMethodLabels,c.value)));
}
export function chapterUpdateLabel(change:ChapterFieldChange){
 if(change.field==='confidence')return 'Confidence: '+(change.value===null?'Not set':chapterConfidenceLabels[change.value]);
 if(change.field==='studyMethod')return 'Study method: '+(change.value===null?'Not set':chapterStudyMethodLabels[change.value]);
 return 'Self-reported progress: '+statusLabels[change.value];
}
export function chapterCurrentLabel(chapter:ExamChapter,field:ChapterFieldChange['field']){
 return chapterUpdateLabel(field==='status'?{field,value:chapter.status}:field==='confidence'?{field,value:chapter.confidence??null}:{field,value:chapter.studyMethod??null});
}
export function chapterUpdateChoices(cards:readonly ProjectCard[],request:ChapterUpdateRequest):ChapterUpdateChoice[]{
 if(!validRequest(request))return [];
 const choices:ChapterUpdateChoice[]=[];
 for(const card of cards){
  if(card.kind!=='exam'||card.completed||card.archived||cards.filter(c=>c.id===card.id).length!==1||request.exam&&key(card.title)!==key(request.exam))continue;
  const chapters=card.chapters??[];
  for(const chapter of chapters){
   if(!validExamChapter(chapter)||chapters.filter(c=>c.id===chapter.id).length!==1||key(chapter.title)!==key(request.chapter)||request.subject&&key(chapter.subject)!==key(request.subject))continue;
   choices.push({cardId:card.id,title:card.title,dueDate:card.dueDate,chapter});
  }
 }
 return choices.sort((a,b)=>a.title.localeCompare(b.title)||a.chapter.subject.localeCompare(b.chapter.subject)||a.cardId.localeCompare(b.cardId)||a.chapter.id.localeCompare(b.chapter.id));
}
export function makeChapterUpdateReview(cards:readonly ProjectCard[],request:ChapterUpdateRequest,owner:string,day:string,zone:string):ChapterUpdateReview|null{
 if(!owner||!zone||!validProjectDate(day))return null;
 const choices=chapterUpdateChoices(cards,request);
 return choices.length&&choices.length<=8?{owner,day,zone,request,choices}:null;
}
export function verifyChapterUpdateReview(review:ChapterUpdateReview,cards:readonly ProjectCard[],owner:string,day:string,zone:string):boolean{
 if(review.owner!==owner||review.day!==day||review.zone!==zone)return false;
 const current=makeChapterUpdateReview(cards,review.request,owner,day,zone);
 return !!current&&JSON.stringify(current)===JSON.stringify(review);
}
export function chapterUpdateUnchanged(choice:ChapterUpdateChoice,request:ChapterUpdateRequest){
 return (choice.chapter[request.change.field]??null)===request.change.value;
}
export function applyChapterUpdateReview(review:ChapterUpdateReview,choice:ChapterUpdateChoice,cards:ProjectCard[],owner:string,day:string,zone:string):{cards:ProjectCard[]}|{error:string}{
 if(!verifyChapterUpdateReview(review,cards,owner,day,zone)||!review.choices.some(c=>JSON.stringify(c)===JSON.stringify(choice)))return {error:'The saved chapter or calendar changed. Ask again before confirming.'};
 if(chapterUpdateUnchanged(choice,review.request))return {error:'That chapter already has this value.'};
 const card=cards.find(c=>c.id===choice.cardId)!;
 const change=review.request.change,replacement={...choice.chapter};
 if(change.field==='status')replacement.status=change.value;
 else if(change.field==='confidence'){if(change.value===null)delete replacement.confidence;else replacement.confidence=change.value;}
 else {if(change.value===null)delete replacement.studyMethod;else replacement.studyMethod=change.value;}
 const result=applyReviewedChapter(card,choice.chapter,replacement,day);
 if('error'in result)return result;
 // This changes only a personal declaration; never rewrite an existing study
 // block, its method snapshot, or an actual study/revision result.
 return {cards:cards.map(c=>c.id===card.id?{...card,chapters:result.card.chapters}:c)};
}
