import {sortProjectCards,type ProjectCard} from './projects';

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

export type ProjectLibrarySort='deadline'|'name';
export const PROJECT_LIBRARY_PAGE_SIZE=8;
/** Browse-only ordering, never changes a card or the planner's deadline policy. */
export function sortProjectLibrary(cards:readonly ProjectCard[],sort:ProjectLibrarySort):ProjectCard[]{
 return sort==='name'?[...cards].sort((a,b)=>a.title.localeCompare(b.title,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id)):sortProjectCards(cards);
}
/** Page the complete matching list, not the source document. Shrinking a
 * result clamps to the last available page, and empty results have no rows. */
export function projectLibraryPage<T>(rows:readonly T[],requested:number){
 const pages=Math.max(1,Math.ceil(rows.length/PROJECT_LIBRARY_PAGE_SIZE));
 const page=Math.max(0,Math.min(pages-1,Number.isSafeInteger(requested)?requested:0));
 const start=page*PROJECT_LIBRARY_PAGE_SIZE,end=Math.min(rows.length,start+PROJECT_LIBRARY_PAGE_SIZE);
 return {page,pages,start,end,total:rows.length,rows:rows.slice(start,end)};
}
