import {type ProjectCard} from './projects';
import {isManualProjectNote} from './projectProgress';
import {cardNotesRange,type CardNotesWindow} from './chatProgressBatch';

export type NamedNotesBasis='dated'|'recorded';
export type NamedNotesWindow=CardNotesWindow|'month';
export type NamedNotesRequest={kind:ProjectCard['kind'];title:string;window:NamedNotesWindow;basis:NamedNotesBasis};
const normalized=(s:string)=>s.trim().replace(/\s+/gu,' ').normalize('NFC').toLocaleLowerCase('en');
const period='(today|yesterday|this week|(?:in |over )?the (?:last|past) (?:7|seven|30|thirty) days)';
const pattern=new RegExp('^(?:please )?(?:(show(?: me)?|review|list) (?:my )?(?:saved )?(?:progress(?: notes)?|notes) (?:for|on) (?:my )?|(what (?:progress )?did i (?:log|record)) (?:for|on) (?:my )?)(exam|project)\\s+(.+?)\\s+(?:for )?'+period+'$','i');
/** A deliberately bounded read request, distinct from "log progress", generic
 * conversation and unlabelled claims of work. Never guess the card kind. */
export function parseNamedCardNotes(message:string):NamedNotesRequest|null{
 const text=message.trim().replace(/\s+/gu,' ').replace(/[.!?]+$/,'');
 const match=pattern.exec(text);
 if(!match)return null;
 const title=match[4].trim().replace(/^["“']|["”']$/g,'').trim();
 if(!title||title.length>120)return null;
 const value=match[5].toLowerCase();
 const window:NamedNotesWindow=value==='today'?'today':value==='yesterday'?'yesterday':value==='this week'?'week_to_date':/30|thirty/.test(value)?'month':'week';
 return {kind:match[3].toLowerCase() as ProjectCard['kind'],title,window,basis:match[2]?'recorded':'dated'};
}
export function namedNotesCandidates(cards:readonly ProjectCard[],request:NamedNotesRequest):ProjectCard[]|null{
 if(new Set(cards.map(card=>card.id)).size!==cards.length)return null;
 return cards.filter(card=>card.kind===request.kind&&normalized(card.title)===normalized(request.title));
}
export const namedNotesRange=cardNotesRange;
/** All matching authored notes, untruncated. The other progress records
 * (focus/recall) have separate provenance and are never counted as notes. */
export function namedCardNotes(card:ProjectCard,day:string,request:NamedNotesRequest,basis:NamedNotesBasis){
 const range=namedNotesRange(day,request.window);
 if(!range||card.kind!==request.kind||normalized(card.title)!==normalized(request.title)||new Set(card.progress.map(note=>note.id)).size!==card.progress.length)return null;
 const notes=card.progress.filter(isManualProjectNote).filter(row=>{
  const date=basis==='recorded'?(row.recordedOn??row.date):row.date;
  return date>=range.start&&date<=range.end&&(row.recordedOn??row.date)<=day;
 }).sort((a,b)=>{
  const date=(row:typeof a)=>basis==='recorded'?(row.recordedOn??row.date):row.date;
  return date(b).localeCompare(date(a));
 });
 return {...range,notes};
}
