import {chapterSubjectKey} from './chapterIdentity';
import {syllabusChapterScope,type ExamChapter} from './revisionPlan';
import {validProjectDate,type ProjectCard} from './projects';

type Request={exam:string;subject:string;chapters:{numbers:number[]}|{titles:string[]}};
export type ChapterPlanIntent={kind:'clarify'}|{kind:'review';request:Request};
const clean=chapterSubjectKey;
const validName=(s:string,max:number)=>!!s.trim()&&s.length<=max&&!/[\r\n|]/.test(s);
/** Explicit selection only. Never interpret array position as chapter number. */
export function parseChatChapterPlan(raw:string):ChapterPlanIntent|null{
 const text=raw.trim();
 const prefix=/^(?:please\s+)?(?:plan\s+(?:to\s+)?)?study\s+(?:chapters?|topics?)\b/i.exec(text);
 if(!prefix)return null;
 const body=text.slice(prefix[0].length).trim();
 const pipe=/^(.+?)\s+for\s+(?:my\s+)?exam\s*:?\s*(.+?)\s*\|\s*(.+)$/i.exec(body);
 const natural=/^(.+?)\s+in\s+(.+?)\s+for\s+(?:my\s+)?exam\s*:?\s*(.+)$/i.exec(body);
 const fields=pipe??(natural?[natural[0],natural[1],natural[3],natural[2]]:null);
 if(!fields)return {kind:'clarify'};
 const [,selection,exam,subject]=fields.map(s=>s.trim());
 if(!validName(exam,100)||!validName(subject,60)||/[;\r\n]/.test(exam+subject))return {kind:'clarify'};
 const numeric=/^(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/.exec(selection);
 if(numeric){
  const first=Number(numeric[1]),last=Number(numeric[2]??numeric[1]);
  if(first<1||last<first||last-first>19)return {kind:'clarify'};
  return {kind:'review',request:{exam,subject,chapters:{numbers:Array.from({length:last-first+1},(_,i)=>first+i)}}};
 }
 // Named chapters are explicitly quoted, separated by commas, not fuzzy text.
 const names=selection.split(/\s*,\s*/).map(s=>/^["“]([^"“”]+)["”]$/.exec(s)?.[1]?.trim()??'');
 if(!names.length||names.length>20||names.some(n=>!validName(n,100))||new Set(names.map(clean)).size!==names.length)return {kind:'clarify'};
 return {kind:'review',request:{exam,subject,chapters:{titles:names}}};
}
export type ChatChapterPlanSeed={owner:string;day:string;zone:string;original:ProjectCard;syllabusChapters:ExamChapter[]};
export function makeChatChapterPlanSeed(cards:readonly ProjectCard[],request:Request,owner:string,day:string,zone:string):ChatChapterPlanSeed|null{
 if(!owner||!zone||!validProjectDate(day))return null;
 const matches=cards.filter(c=>c.kind==='exam'&&!c.completed&&!c.archived&&clean(c.title)===clean(request.exam));
 if(matches.length!==1)return null;
 const card=matches[0];
 if(cards.filter(c=>c.id===card.id).length!==1)return null;
 const pool=(card.chapters??[]).filter(c=>clean(c.subject)===clean(request.subject));
 if(!card.dueDate||card.dueDate<=day)return null;
 const requested='numbers'in request.chapters?request.chapters.numbers.map(n=>pool.filter(c=>{
  const m=/^chapter\s+(\d{1,3})(?:\s*[:–—-]\s*.+)?$/i.exec(c.title.trim());
  return !!m&&Number(m[1])===n;
 })):request.chapters.titles.map(n=>pool.filter(c=>clean(c.title)===clean(n)));
 if(!requested.length||requested.some(r=>r.length!==1))return null;
 const scope=syllabusChapterScope(card,day,requested.map(r=>r[0]));
 return scope?{owner,day,zone,original:card,syllabusChapters:requested.map(r=>({...r[0]}))}:null;
}
export function verifyChatChapterPlanSeed(seed:ChatChapterPlanSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):boolean{
 if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectDate(day))return false;
 const matches=cards.filter(c=>c.id===seed.original.id);
 return matches.length===1&&!matches[0].archived&&!matches[0].completed&&matches[0].kind==='exam'&&!!matches[0].dueDate&&matches[0].dueDate>day&&
 JSON.stringify(matches[0])===JSON.stringify(seed.original)&&!!syllabusChapterScope(matches[0],day,seed.syllabusChapters);
}
