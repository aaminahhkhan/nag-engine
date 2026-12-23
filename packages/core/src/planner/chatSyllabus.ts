import type {ProjectCard} from './projects';
import {validExamChapter,validateExamChapter,type ExamChapter,type ChapterDifficulty} from './revisionPlan';

export type CapturedChapter={subject:string;title:string;minutes:string};
export type ChapterCapture={examName:string|null;rows:CapturedChapter[]};
export type ChapterReviewRow=CapturedChapter&{id:string;selected:boolean;difficulty:ChapterDifficulty};
export type ChapterImport={id:string;targetId:string;targetTitle:string;rows:ExamChapter[]};
export type ChapterImportOutcome='saved'|'already-saved'|'changed'|'duplicate'|'invalid';
const clean=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
export const chapterIdentityKey=(c:Pick<ExamChapter,'subject'|'title'>)=>JSON.stringify([clean(c.subject),clean(c.title)]);
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Safe, user-directed parsing. Semicolons/newlines separate chapters;
 * colon or spaced slash separates a subject and a topic. Blank estimates
 * remain blank for review; no inference or partial save. */
export function captureSyllabus(text:string):{kind:'capture';capture:ChapterCapture}|{kind:'invalid'}|null {
 const input=text.trim();
 const command=/^(?:add|draft|list)\s+(?:these\s+)?(?:chapters|syllabus(?:\s+topics)?)(?:\s+(?:to|for)\s+([^:\n]{1,100}))?\s*:\s*([\s\S]*)$/i.exec(input);
 const natural=/^for\s+([^,\n]{1,100}),\s*(?:i (?:need|want|have) to (?:study|revise|cover)|my chapters are)\s+([\s\S]*)$/i.exec(input);
 if(!command&&!natural){
  if(/^(?:add|draft|list)\s+(?:these\s+)?(?:chapters|syllabus(?:\s+topics)?)\b/i.test(input))return {kind:'invalid'};
  return null;
 }
 const found=command??natural!;
 if(input.length>=1500)return {kind:'invalid'};
 const examName=found[1]?.trim()||null, raw=found[2].split(/[;\n]+/).map(s=>s.trim()).filter(Boolean);
 if(!raw.length||raw.length>12)return {kind:'invalid'};
 const rows:CapturedChapter[]=[];
 for(const part of raw){
  const divided=part.split(/\s+\/\s+/);
  let subject='',title='',minutes='';
  if(divided.length===2||divided.length===3){
   subject=divided[0].trim();title=divided[1].trim();
   if(divided.length===3){
    const time=/^(\d{1,4})(?:\s*(?:min(?:ute)?s?))?$/i.exec(divided[2].trim());
    if(!time)return {kind:'invalid'};minutes=time[1];
   }
  }else if(divided.length===1){
   const row=/^([^:]{1,60}):\s*(.+)$/u.exec(part);if(!row)return {kind:'invalid'};
   subject=row[1].trim();title=row[2].trim();
   const time=/\s*(?:\((\d{1,4})\s*(?:min(?:ute)?s?)\)|\s+for\s+(\d{1,4})\s*(?:min(?:ute)?s?))\s*$/i.exec(title);
   if(time){minutes=time[1]??time[2];title=title.slice(0,time.index).trim();}
  }else return {kind:'invalid'};
  if(!subject||subject.length>60||!title||title.length>100)return {kind:'invalid'};
  rows.push({subject,title,minutes});
 }
 return {kind:'capture',capture:{examName,rows}};
}
export function syllabusTargets(cards:readonly ProjectCard[],examName:string|null):ProjectCard[]{
 return cards.filter(c=>c.kind==='exam'&&!c.completed&&(!examName||clean(c.title)===clean(examName)))
  .sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
export function prepareChapterImport(id:string,target:ProjectCard|undefined,rows:readonly ChapterReviewRow[]):{value:ChapterImport}|{error:string}{
 if(!target||target.kind!=='exam'||target.completed)return {error:'Choose an active exam first.'};
 const selected=rows.filter(r=>r.selected);
 if(!selected.length||selected.length>12)return {error:'Choose one to twelve chapters.'};
 const chapters:ExamChapter[]=[];
 for(const row of selected){
  const check=validateExamChapter({...row,status:'not-started'});
  if('error'in check)return {error:check.error};
  chapters.push(check.value);
 }
 const value={id,targetId:target.id,targetTitle:target.title,rows:chapters};
 if(new Set(chapters.map(chapterIdentityKey)).size!==chapters.length)return {error:'Two selected chapters have the same subject and name. Keep only one.'};
 if(!validChapterImport(value))return {error:'Check the chapter names, estimates and difficulty.'};
 return {value};
}
export function validChapterImport(input:unknown):input is ChapterImport{
 const v=input as ChapterImport;
 return !!v&&typeof v.id==='string'&&idPattern.test(v.id)&&typeof v.targetId==='string'&&!!v.targetId&&v.targetId.length<=150&&
  typeof v.targetTitle==='string'&&!!v.targetTitle.trim()&&v.targetTitle.length<=100&&
  Array.isArray(v.rows)&&v.rows.length>0&&v.rows.length<=12&&v.rows.every(r=>validExamChapter(r)&&idPattern.test(r.id)&&r.subject===r.subject.trim()&&r.title===r.title.trim()&&r.status==='not-started')&&
  new Set(v.rows.map(r=>r.id)).size===v.rows.length&&new Set(v.rows.map(chapterIdentityKey)).size===v.rows.length;
}
export type ChapterImportResult={cards:ProjectCard[];outcome:ChapterImportOutcome};
/** An account-local immutable receipt, stored WITH the chapters in one card
 * write, prevents a lost response/reload from duplicating even removed or
 * subsequently edited chapters. A stale target or one duplicate blocks all. */
export function applyChapterImport(cards:ProjectCard[],batch:ChapterImport):ChapterImportResult{
 const fail=(outcome:ChapterImportOutcome):ChapterImportResult=>({cards,outcome});
 if(!validChapterImport(batch))return fail('invalid');
 const receipts=cards.flatMap(c=>(c.syllabusImports??[]).filter(r=>r.id===batch.id));
 if(receipts.length)return receipts.length===1&&JSON.stringify(receipts[0])===JSON.stringify(batch)?fail('already-saved'):fail('invalid');
 const target=cards.find(c=>c.id===batch.targetId);
 if(!target||target.kind!=='exam'||target.completed||target.title!==batch.targetTitle)return fail('changed');
 const existing=target.chapters??[];
 const keys=new Set(existing.map(chapterIdentityKey)),ids=new Set(existing.map(c=>c.id));
 if(batch.rows.some(r=>keys.has(chapterIdentityKey(r))||ids.has(r.id)))return fail('duplicate');
 return {cards:cards.map(c=>c.id===batch.targetId?{...c,chapters:[...existing,...batch.rows],syllabusImports:[...(c.syllabusImports??[]),batch]}:c),outcome:'saved'};
}

/** Read-only syllabus questions require the exact saved exam name. */
export function syllabusStatusQuery(text:string):string|null {
 const match=/^(?:what chapters (?:are left|do i have left) (?:for|in)|show (?:me )?(?:the |my )?syllabus (?:for|of)|how (?:much|far) have i studied for)\s+(.{1,100}?)[.?!]?$/i.exec(text.trim());
 return match?.[1]?.trim()||null;
}
