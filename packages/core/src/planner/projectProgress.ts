import {validProjectDate,type ProjectCard,type ProjectProgress} from './projects';

export type ProjectProgressKind='note'|'focus'|'recall';
export type ProjectProgressFilter='all'|ProjectProgressKind;
export const projectProgressKind=(entry:ProjectProgress):ProjectProgressKind=>
 entry.revisionRound?'recall':entry.focusLog?'focus':'note';
export const validProjectProgressNote=(note:unknown):note is string=>
 typeof note==='string'&&!!note.trim()&&note.trim().length<=400;
const noteKey=(value:string)=>value.trim().replace(/\s+/g,' ');
export const isManualProjectNote=(entry:ProjectProgress):boolean=>
 !!entry&&typeof entry.id==='string'&&!!entry.id&&validProjectDate(entry.date)&&typeof entry.note==='string'&&!entry.focusLog&&!entry.revisionRound;
export function hasMatchingProjectNote(card:ProjectCard,day:string,note:string,exceptId?:string):boolean{
 return card.progress.some(entry=>entry.id!==exceptId&&entry.date===day&&isManualProjectNote(entry)&&noteKey(entry.note)===noteKey(note));
}
export type ProjectProgressChange=
 | {kind:'add';id:string;day:string;note:string}
 | {kind:'edit';original:ProjectProgress;note:string}
 | {kind:'remove';original:ProjectProgress};
export function sameManualProjectNote(first:ProjectProgress,second:ProjectProgress):boolean{
 return isManualProjectNote(first)&&isManualProjectNote(second)&&first.id===second.id&&first.date===second.date&&first.note===second.note;
}
/** Only authored notes are mutable. Focus and recall evidence and all other
 * project fields remain exact. An edit cannot resurrect or overwrite a changed
 * record, change its date, or mint a study/reward result. */
export function applyProjectProgressChange(card:ProjectCard,change:ProjectProgressChange):{card:ProjectCard}|{error:string}{
 const rows=card.progress;
 if(!Array.isArray(rows)||new Set(rows.map(r=>r.id)).size!==rows.length)return {error:'The saved progress history could not be verified.'};
 if(change.kind==='add'){
  if(!change.id||!validProjectDate(change.day)||!validProjectProgressNote(change.note))return {error:'Enter a progress note of up to 400 characters.'};
  const saved={id:change.id,date:change.day,note:change.note.trim()};
  const sameId=rows.find(r=>r.id===saved.id);
  if(sameId)return sameManualProjectNote(sameId,saved)?{card}:{error:'This note ID is already used. Open a fresh review.'};
  if(hasMatchingProjectNote(card,saved.date,saved.note))return {error:'This progress note is already saved for today.'};
  return {card:{...card,progress:[saved,...rows]}};
 }
 const original=change.original,current=rows.find(r=>r.id===original?.id);
 if(!original||!current||!sameManualProjectNote(current,original))return {error:'This saved note changed or is not editable. Cancel and open a fresh review.'};
 if(change.kind==='remove')return {card:{...card,progress:rows.filter(r=>r.id!==original.id)}};
 if(!validProjectProgressNote(change.note))return {error:'Enter a progress note of up to 400 characters.'};
 const note=change.note.trim();
 if(note===current.note)return {card};
 if(hasMatchingProjectNote(card,current.date,note,current.id))return {error:'That progress note is already saved on this date.'};
 return {card:{...card,progress:rows.map(r=>r.id===current.id?{...current,note}:r)}};
}
/** Search only visible record text and date. No hidden recall answers or
 * inferred outcomes are searchable; within a day preserve original order. */
export function projectProgressRecords(entries:readonly ProjectProgress[],filter:ProjectProgressFilter,query:string):ProjectProgress[]{
 const terms=query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
 return entries.filter(entry=>(filter==='all'||projectProgressKind(entry)===filter)&&
  terms.every(term=>(entry.date+' '+entry.note).toLowerCase().includes(term)))
  .sort((a,b)=>b.date.localeCompare(a.date));
}
