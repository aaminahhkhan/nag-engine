import type {ProjectCard} from './projects';

export type CardLibraryMatch = {kind:'title'|'next-step'|'chapter'|'learning-step';label:string};

const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');

/** A bounded, device-local read of labels the owner already sees in their
 * card. Deliberately exclude private notes, question answers, file clues,
 * link URLs and other record contents. Tokens must match one real entry. */
export function projectLibraryMatch(card:ProjectCard,query:string):CardLibraryMatch|null {
 const q=normalize(query.slice(0,100));
 if(!q)return null;
 const terms=q.split(' ');
 const matches=(text:string)=>{const value=normalize(text);return terms.every(term=>value.includes(term));};
 if(matches(card.title))return {kind:'title',label:card.title};
 if(matches(card.nextStep))return {kind:'next-step',label:card.nextStep};
 if(card.kind==='exam'){
  const chapter=(card.chapters??[]).find(entry=>matches(entry.subject+' '+entry.title));
  if(chapter)return {kind:'chapter',label:chapter.subject+' · '+chapter.title};
 }else{
  const step=(card.learningPath??[]).find(entry=>matches(entry.title));
  if(step)return {kind:'learning-step',label:step.title};
 }
 return null;
}
