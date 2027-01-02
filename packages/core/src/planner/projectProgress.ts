import {validProjectDate,type ProjectCard,type ProjectProgress} from './projects';

export type ProjectProgressKind='note'|'focus'|'recall';
export type ProjectProgressFilter='all'|ProjectProgressKind;
export const projectProgressKind=(entry:ProjectProgress):ProjectProgressKind=>
 entry.revisionRound?'recall':entry.focusLog?'focus':'note';
export const validProjectProgressNote=(note:unknown):note is string=>
 typeof note==='string'&&!!note.trim()&&note.trim().length<=400;
/** Historical notes retain the real entry date. No timestamp or completion
 * is inferred from the date the user chose for their own words. */
export function validProjectProgressDate(day:string,recordedOn:string):boolean{
 return validProjectDate(day)&&validProjectDate(recordedOn)&&day<=recordedOn;
}
/** A user's retrospective estimate, never a checked session or measured timer. */
export function validReportedStudyMinutes(value:unknown):value is number{
 return typeof value==='number'&&Number.isSafeInteger(value)&&value>=1&&value<=1440;
}
export function parseReportedStudyMinutes(value:string):number|null{
 const text=value.trim();return /^[0-9]{1,4}$/.test(text)&&validReportedStudyMinutes(Number(text))?Number(text):null;
}
export function validProgressNoteProvenance(entry:ProjectProgress):boolean{
 if(entry.reportedStudyMinutes!==undefined&&(!validReportedStudyMinutes(entry.reportedStudyMinutes)||entry.focusLog!==undefined||entry.revisionRound!==undefined||!validProjectProgressNote(entry.note)))return false;
 return entry.recordedOn===undefined||(!entry.focusLog&&!entry.revisionRound&&
  typeof entry.recordedOn==='string'&&validProjectProgressDate(entry.date,entry.recordedOn)&&entry.date<entry.recordedOn);
}
const noteKey=(value:string)=>value.trim().replace(/\s+/g,' ');
export const isManualProjectNote=(entry:ProjectProgress):boolean=>
 !!entry&&typeof entry.id==='string'&&!!entry.id&&validProjectDate(entry.date)&&typeof entry.note==='string'&&!entry.focusLog&&!entry.revisionRound&&validProgressNoteProvenance(entry);
export function hasMatchingProjectNote(card:ProjectCard,day:string,note:string,exceptId?:string):boolean{
 return card.progress.some(entry=>entry.id!==exceptId&&entry.date===day&&isManualProjectNote(entry)&&noteKey(entry.note)===noteKey(note));
}
export type ProjectProgressChange=
 | {kind:'add';id:string;day:string;recordedOn:string;note:string;reportedStudyMinutes?:number}
 | {kind:'edit';original:ProjectProgress;note:string;reportedStudyMinutes?:number}
 | {kind:'remove';original:ProjectProgress};
export function sameManualProjectNote(first:ProjectProgress,second:ProjectProgress):boolean{
 return isManualProjectNote(first)&&isManualProjectNote(second)&&first.id===second.id&&first.date===second.date&&first.note===second.note&&first.recordedOn===second.recordedOn&&first.reportedStudyMinutes===second.reportedStudyMinutes;
}
/** Only authored notes are mutable. Focus and recall evidence and all other
 * project fields remain exact. An edit cannot resurrect or overwrite a changed
 * record, change its date, or mint a study/reward result. */
export function applyProjectProgressChange(card:ProjectCard,change:ProjectProgressChange):{card:ProjectCard}|{error:string}{
 const rows=card.progress;
 if(!Array.isArray(rows)||new Set(rows.map(r=>r.id)).size!==rows.length)return {error:'The saved progress history could not be verified.'};
 if(change.kind==='add'){
  if(!change.id||!validProjectProgressNote(change.note))return {error:'Enter a progress note of up to 400 characters.'};
  if(!validProjectProgressDate(change.day,change.recordedOn))return {error:'Choose a real note date no later than today.'};
  if(change.reportedStudyMinutes!==undefined&&!validReportedStudyMinutes(change.reportedStudyMinutes))return {error:'Enter whole study minutes from 1 to 1440.'};
  const saved:ProjectProgress={id:change.id,date:change.day,note:change.note.trim(),...(change.reportedStudyMinutes!==undefined?{reportedStudyMinutes:change.reportedStudyMinutes}:{}),...(change.day<change.recordedOn?{recordedOn:change.recordedOn}:{})};
  const sameId=rows.find(r=>r.id===saved.id);
  if(sameId)return sameManualProjectNote(sameId,saved)?{card}:{error:'This note ID is already used. Open a fresh review.'};
  if(hasMatchingProjectNote(card,saved.date,saved.note))return {error:change.reportedStudyMinutes!==undefined?'A note with that wording is already saved for this date. Review your saved records first.':change.day===change.recordedOn?'This progress note is already saved for today.':'This progress note is already saved for the selected date.'};
  return {card:{...card,progress:[saved,...rows]}};
 }
 const original=change.original,current=rows.find(r=>r.id===original?.id);
 if(!original||!current||!sameManualProjectNote(current,original))return {error:'This saved note changed or is not editable. Cancel and open a fresh review.'};
 if(change.kind==='remove')return {card:{...card,progress:rows.filter(r=>r.id!==original.id)}};
 if(!validProjectProgressNote(change.note))return {error:'Enter a progress note of up to 400 characters.'};
 const note=change.note.trim();
 if(change.reportedStudyMinutes!==undefined&&(current.reportedStudyMinutes===undefined||!validReportedStudyMinutes(change.reportedStudyMinutes)))return {error:'Open a valid self-reported study record to change its minutes.'};
 const minutes=change.reportedStudyMinutes??current.reportedStudyMinutes;
 if(note===current.note&&minutes===current.reportedStudyMinutes)return {card};
 if(hasMatchingProjectNote(card,current.date,note,current.id))return {error:'That progress note is already saved on this date.'};
 return {card:{...card,progress:rows.map(r=>r.id===current.id?{...current,note,...(minutes===undefined?{}:{reportedStudyMinutes:minutes})}:r)}};
}
/** Search only visible record text and date. No hidden recall answers or
 * inferred outcomes are searchable; within a day preserve original order. */
export function projectProgressRecords(entries:readonly ProjectProgress[],filter:ProjectProgressFilter,query:string):ProjectProgress[]{
 const terms=query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
 return entries.filter(entry=>(filter==='all'||projectProgressKind(entry)===filter)&&
  terms.every(term=>(entry.date+' '+entry.note+(entry.reportedStudyMinutes!==undefined?' '+entry.reportedStudyMinutes+' min self-reported study':'')).toLowerCase().includes(term)))
  .sort((a,b)=>b.date.localeCompare(a.date));
}
