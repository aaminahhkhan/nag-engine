import {validRevisionQuestion,revisionPromptKey} from './revisionPlan';
import {validProjectDate,type ProjectCard,type RevisionQuestion} from './projects';

export type RevisionBatchRow={prompt:string;answer:string;explanation?:string};
export type RevisionBatchSelection=RevisionBatchRow&{id:string};
export type RevisionBatchReview={original:ProjectCard;owner:string;day:string;zone:string;rows:RevisionBatchSelection[];chapterId:string|null};
const nameKey=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();
const maxRows=10;

/** The explicit separators are required; never infer or generate an answer.
 * A draft can be edited before the user chooses what to save. */
export function parseRevisionBatch(text:string):{rows:RevisionBatchRow[]}|{error:string}{
 if(typeof text!=='string'||text.length>5000)return {error:'Keep the list under 5,000 characters.'};
 const lines=text.split(/\r?\n|;\s*(?=Q\s*:)/i).map(line=>line.trim()).filter(Boolean);
 if(!lines.length||lines.length>maxRows)return {error:'Write one to ten recall cards, one per line or separated by semicolons before Q:.'};
 const rows:RevisionBatchRow[]=[],names=new Set<string>();
 for(const line of lines){
  const parts=line.split(/\s+\|\s+(?=(?:A|Why)\s*:)/i);
  const q=/^Q\s*:\s*(.+)$/i.exec(parts[0]);
  const a=parts.length>=2?/^A\s*:\s*(.+)$/i.exec(parts[1]):null;
  const why=parts.length===3?/^Why\s*:\s*(.+)$/i.exec(parts[2]):null;
  if(!q||!a||parts.length>3||parts.length===3&&!why)return {error:'Use Q: question | A: answer, with optional | Why: explanation. Separate cards with a new line or semicolon before Q:.'};
  const row:RevisionBatchRow={prompt:q[1].trim(),answer:a[1].trim(),...(why?{explanation:why[1].trim()}:{})};
  if(!validRevisionQuestion({id:'draft',...row})||names.has(revisionPromptKey(row.prompt)))return {error:'Give each card a distinct question and a nonempty answer within the length limits.'};
  names.add(revisionPromptKey(row.prompt));rows.push(row);
 }
 return {rows};
}

/** Atomic append. Existing cards, histories, chapters and schedules stay intact.
 * Duplicate names are intentionally refused rather than silently overwritten. */
export function applyRevisionBatch(card:ProjectCard,rows:readonly RevisionBatchSelection[],chapterId:string|null,today:string):{card:ProjectCard;questions:RevisionQuestion[]}|{error:string}{
 if(card.completed||!['project','exam'].includes(card.kind)||!validProjectDate(today)||!Array.isArray(rows)||rows.length<1||rows.length>maxRows)
  return {error:'Choose one to ten reviewed cards on an active saved project or exam.'};
 if(chapterId!==null&&(typeof chapterId!=='string'||card.chapters?.filter(c=>c.id===chapterId).length!==1))
  return {error:'The selected chapter changed. Open a new review.'};
 const before=card.revisionQuestions??[];
 if(!before.every(validRevisionQuestion)||new Set(before.map(q=>q.id)).size!==before.length)return {error:'The saved recall cards could not be verified.'};
 const ids=new Set(before.map(q=>q.id)),names=new Set(before.map(q=>revisionPromptKey(q.prompt))),questions:RevisionQuestion[]=[];
 for(const row of rows){
  if(!row||typeof row.id!=='string'||typeof row.prompt!=='string'||typeof row.answer!=='string'||row.prompt!==row.prompt.trim()||row.answer!==row.answer.trim()||
    (row.explanation!==undefined&&typeof row.explanation!=='string'))return {error:'The reviewed rows changed. Open a fresh review.'};
  const question:RevisionQuestion={id:row.id,prompt:row.prompt,answer:row.answer,...(row.explanation!==undefined?{explanation:row.explanation}:{}),...(chapterId?{chapterId}:{})};
  if(!validRevisionQuestion(question)||ids.has(question.id)||names.has(revisionPromptKey(question.prompt)))return {error:'A question or card ID is already saved, repeated, or invalid. Edit the list before saving.'};
  ids.add(question.id);names.add(revisionPromptKey(question.prompt));questions.push(question);
 }
 return {card:{...card,revisionQuestions:[...before,...questions]},questions};
}

export type ChatRevisionBatchRequest={title:string;text:string;rows:RevisionBatchRow[]};
export type ChatRevisionBatchIntent={kind:'review';request:ChatRevisionBatchRequest}|{kind:'clarify';error:string};
export function parseChatRevisionBatch(message:string):ChatRevisionBatchIntent|null{
 const prefix=/^(?:please\s+)?(?:add|draft)\s+(?:revision cards|recall cards|flashcards)\b\s*/i.exec(message.trim());
 if(!prefix)return null;
 const match=/^(?:to|for)\s+(?:my\s+)?(?:"([^"]+)"|“([^”]+)”|([^:]+))\s*:\s*([\s\S]*)$/i.exec(message.trim().slice(prefix[0].length));
 if(!match)return {kind:'clarify',error:'Tell me the exact saved project or exam name, then a colon and your question and answer text.'};
 const title=(match[1]??match[2]??match[3]).trim(),text=match[4].trim();
 if(!title||title.length>100)return {kind:'clarify',error:'Use the exact saved card name (up to 100 characters).'};
 const parsed=parseRevisionBatch(text);
 return 'error'in parsed?{kind:'clarify',error:parsed.error}:{kind:'review',request:{title,text,rows:parsed.rows}};
}
export function chatRevisionBatchMatches(cards:readonly ProjectCard[],title:string):ProjectCard[]{
 const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 return cards.filter(card=>!card.completed&&(card.kind==='exam'||card.kind==='project')&&nameKey(card.title)===nameKey(title)&&counts.get(card.id)===1);
}
export type ChatRevisionBatchSeed={owner:string;day:string;zone:string;original:ProjectCard;revisionText:string};
export function verifyChatRevisionBatchSeed(seed:ChatRevisionBatchSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):string|null{
 if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectDate(day)||!seed.original||typeof seed.revisionText!=='string')return null;
 const matches=cards.filter(card=>card.id===seed.original.id);
 if(matches.length!==1||matches[0].completed||!['exam','project'].includes(matches[0].kind)||JSON.stringify(matches[0])!==JSON.stringify(seed.original))return null;
 return 'error'in parseRevisionBatch(seed.revisionText)?null:seed.revisionText;
}
