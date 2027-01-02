import {validProjectDate,type ProjectCard} from './projects';
import {reviewProjectReference,validProjectReferences,type ProjectReference} from './projectReferences';

type NamedReferenceTarget={title:string;cardKind?:ProjectCard['kind']};
export type CardReferenceIntent=({kind:'capture';label:string;url:string}&NamedReferenceTarget)|({kind:'read'}&NamedReferenceTarget)|{kind:'clarify';action:'capture'|'read'};
const capturePrefix=/^(?:please\s+)?(?:save|add|keep)\s+(?:(?:a|this|the)\s+)?(?:reference(?:\s+link)?|link)\b/i;
const readPrefix=/^(?:please\s+)?(?:show(?:\s+me)?|list|review|find)\s+(?:my\s+)?(?:saved\s+)?(?:reference\s+links?|references?|links)\b/i;
/** Explicit reference commands and partial drafts are always private. Do not
 * place their text in chat history or use it as a prompt to an optional model. */
export function isPrivateCardReferenceText(text:string):boolean{
 const value=text.trim();
 return capturePrefix.test(value)||readPrefix.test(value);
}
function target(raw:string):NamedReferenceTarget|null{
 let title=raw.trim();
 const kind=/^(exam|project)(?:\s*:\s*|\s+)(.+)$/i.exec(title);
 const cardKind=kind?.[1].toLowerCase() as ProjectCard['kind']|undefined;
 if(kind)title=kind[2].trim();
 if((title.startsWith('"')&&title.endsWith('"'))||(title.startsWith('“')&&title.endsWith('”'))||(title.startsWith("'")&&title.endsWith("'")))title=title.slice(1,-1).trim();
 if(!title||title.length>120||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(title))return null;
 return {title,...(cardKind?{cardKind}:{})};
}
export function parseCardReferenceIntent(message:string):CardReferenceIntent|null{
 const text=message.trim(),capture=capturePrefix.exec(text),read=readPrefix.exec(text);
 if(!capture&&!read)return null;
 const action=capture?'capture':'read';
 if(text.length>1500)return {kind:'clarify',action};
 const rest=text.slice((capture??read)![0].length).trim(),tail=/^(?:for|on|to)\s+(.+)$/is.exec(rest)?.[1];
 if(!tail)return {kind:'clarify',action};
 if(capture){
  const parts=tail.split('|').map(p=>p.trim());
  if(parts.length!==3||parts.some(p=>!p)||parts[1].length>80||parts[2].length>1024)return {kind:'clarify',action};
  const named=target(parts[0]);if(!named)return {kind:'clarify',action};
  // URL validation is the shared reference editor's responsibility; an
  // invalid pasted value remains editable and never leaves this review.
  return {kind:'capture',...named,label:parts[1],url:parts[2]};
 }
 const named=target(tail.replace(/[?]+$/,''));return named?{kind:'read',...named}:{kind:'clarify',action};
}
const normalize=(title:string)=>title.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en');
export function cardReferenceCandidates(cards:readonly ProjectCard[],intent:Exclude<CardReferenceIntent,{kind:'clarify'}>):ProjectCard[]|null{
 if(new Set(cards.map(card=>card.id)).size!==cards.length)return null;
 const matches=cards.filter(card=>(!intent.cardKind||card.kind===intent.cardKind)&&normalize(card.title)===normalize(intent.title));
 if(matches.some(card=>!validProjectReferences(card.references??[])))return null;
 return intent.kind==='capture'?matches.filter(card=>!card.archived):matches;
}
export type CardReferenceCaptureReview={owner:string;day:string;zone:string;original:ProjectCard;reference:ProjectReference};
/** Recompute the existing reference mutation against the exact current card.
 * No tasks, progress, title, schedule, rewards or other cards are modified. */
export function applyCardReferenceCapture(review:CardReferenceCaptureReview,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):{cards:ProjectCard[]}|{error:string}{
 if(!owner||!zone||review.owner!==owner||review.day!==day||review.zone!==zone||!validProjectDate(day)||new Set(cards.map(card=>card.id)).size!==cards.length)
  return {error:'Your account or calendar changed. Open a fresh review.'};
 const card=cards.find(item=>item.id===review.original.id);
 if(!card||card.archived||JSON.stringify(card)!==JSON.stringify(review.original))return {error:'The saved card changed. Close this review and reload Cards.'};
 const next=reviewProjectReference(card.references??[],review.reference,null);
 if('error'in next)return next;
 return {cards:cards.map(item=>item.id===card.id?{...item,references:next.value}:item)};
}
