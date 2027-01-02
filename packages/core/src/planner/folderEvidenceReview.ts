import {profileDayKey} from '../clock/profileDay';
import {validProjectDate,type ProjectCard} from './projects';
import {FILE_SCAN_LIMIT,findFileClues,normalizeFileClue,restoreFileEvidence,type FileClue,type ProjectFileEvidence} from './fileEvidence';

export const FOLDER_REVIEW_CARD_LIMIT=100;
const key=(name:string)=>name.normalize('NFC').toLowerCase();
const validTime=(value:number)=>Number.isSafeInteger(value)&&value>0&&value<=8.64e15;
const sameClue=(a:FileClue,b:FileClue)=>a.name===b.name&&a.modifiedAt===b.modifiedAt;
const sameEvidence=(a:ProjectFileEvidence|null,b:ProjectFileEvidence|null)=>
 a===null||b===null?a===b:sameClue(a,b)&&a.checkedAt===b.checkedAt&&a.source===b.source&&a.transferredAt===b.transferredAt;

export type FolderReviewContext={owner:string;day:string;zone:string};
export type FolderReviewRow={
 cardId:string;title:string;prior:ProjectFileEvidence|null;
 kind:'exact'|'suggested'|'missing'|'ambiguous'|'no_suggestion'|'older_snapshot';
 candidates:FileClue[];more:boolean;
};
export type FolderReview={context:FolderReviewContext;checkedAt:number;count:number;rows:FolderReviewRow[];transferredAt?:number};
export type FolderReviewSelection={cardId:string;file:FileClue};
function validContext(context:FolderReviewContext,at:number){
 if(!context.owner||!context.zone||!validProjectDate(context.day)||!validTime(at))return false;
 try{new Intl.DateTimeFormat('en',{timeZone:context.zone});}catch{return false;}
 return profileDayKey(new Date(at),context.zone)===context.day;
}
/** Inspect only the metadata projection of one explicit folder choice.
 * A partial folder cannot establish uniqueness or absence. Titles only suggest
 * a filename; a clue never proves contents, completion, or ownership. */
export function reviewProjectFolder(cards:readonly ProjectCard[],files:ArrayLike<FileClue>,context:FolderReviewContext,checkedAt:number,transferredAt?:number):{review:FolderReview}|{error:string}{
 if(!validContext(context,checkedAt)||transferredAt!==undefined&&(!validTime(transferredAt)||transferredAt>checkedAt))return {error:'The profile day changed. Open a fresh folder review.'};
 if(!Number.isSafeInteger(files.length)||files.length<0||files.length>FILE_SCAN_LIMIT)
  return {error:'Choose a folder with at most 1,000 files. No partial check was made.'};
 const active=cards.filter(card=>!card.completed);
 if(active.length>FOLDER_REVIEW_CARD_LIMIT)
  return {error:'There are more than 100 active cards. Use a single card’s File evidence check instead.'};
 if(new Set(active.map(c=>c.id)).size!==active.length||active.some(c=>!c.id||!c.title.trim()))
  return {error:'Some saved cards are not uniquely identified. Reload them first.'};
 const byName=new Map<string,{count:number;file:FileClue}>();
 for(let i=0;i<files.length;i++){
  const f=files[i];
  if(!f||typeof f.name!=='string')return {error:'The selected folder did not provide a complete listing. Choose it again.'};
  const clue=normalizeFileClue(f.name,f.modifiedAt);
  if(!clue||clue.name!==f.name)continue;
  const k=key(clue.name),old=byName.get(k);
  if(old)old.count++;else byName.set(k,{count:1,file:clue});
 }
 const uniqueFiles=[...byName.values()].filter(entry=>entry.count===1).map(entry=>entry.file);
 const rows=active.map((card):FolderReviewRow=>{
  const prior=restoreFileEvidence(card.fileEvidence)??null;
  const base={cardId:card.id,title:card.title,prior};
  if(prior){
   if(transferredAt!==undefined&&prior.checkedAt>transferredAt)return {...base,kind:'older_snapshot',candidates:[],more:false};
   const match=byName.get(key(prior.name));
   if(!match)return {...base,kind:'missing',candidates:[],more:false};
   if(match.count!==1)return {...base,kind:'ambiguous',candidates:[],more:false};
   return {...base,kind:'exact',candidates:[match.file],more:false};
  }
  const matches=findFileClues(uniqueFiles,card.title);
  return {...base,kind:matches.matches.length?'suggested':'no_suggestion',candidates:matches.matches.slice(0,5),more:matches.limited||matches.matches.length>5};
 });
 return {review:{context:{...context},checkedAt,count:files.length,rows,...(transferredAt!==undefined?{transferredAt}:{})}};
}
/** A selection is applied in one local storage transaction, not one write per
 * card. Only exact reviewed candidates are accepted and an edited, closed, or
 * replaced card invalidates the entire selected batch. */
export function applyProjectFolderReview(cards:ProjectCard[],review:FolderReview,selected:readonly FolderReviewSelection[],current:FolderReviewContext,now:number):{cards:ProjectCard[];count:number}|{error:string}{
 if(!validContext(current,now)||!validContext(review.context,review.checkedAt)||review.context.owner!==current.owner||
  review.context.day!==current.day||review.context.zone!==current.zone||now<review.checkedAt||review.transferredAt!==undefined&&(!validTime(review.transferredAt)||review.transferredAt>review.checkedAt))
  return {error:'The account or profile day changed. Choose the folder again.'};
 if(!selected.length||selected.length>FOLDER_REVIEW_CARD_LIMIT||new Set(selected.map(s=>s.cardId)).size!==selected.length||
    review.rows.length>FOLDER_REVIEW_CARD_LIMIT||new Set(review.rows.map(r=>r.cardId)).size!==review.rows.length)
  return {error:'Select distinct reviewed cards before saving.'};
 const currentById=new Map(cards.map(c=>[c.id,c]));
 if(currentById.size!==cards.length)return {error:'Saved cards are no longer unique. Reload them.'};
 const reviewedById=new Map(review.rows.map(r=>[r.cardId,r]));
 const updates=new Map<string,ProjectFileEvidence>();
 for(const selection of selected){
  const row=reviewedById.get(selection.cardId),card=currentById.get(selection.cardId);
  if(!row||!card||card.completed||row.title!==card.title||!sameEvidence(row.prior,restoreFileEvidence(card.fileEvidence)??null)||
      (row.kind!=='exact'&&row.kind!=='suggested')||row.prior&&row.prior.checkedAt>(review.transferredAt??review.checkedAt))
   return {error:'A selected card or file clue changed. Nothing was saved; review the folder again.'};
  const candidate=row.candidates.find(file=>sameClue(file,selection.file));
  const normalized=candidate&&normalizeFileClue(candidate.name,candidate.modifiedAt);
  if(!candidate||!normalized||!sameClue(candidate,normalized)||
   (row.kind==='exact'&&(!row.prior||key(row.prior.name)!==key(candidate.name)))||
   (row.kind==='suggested'&&row.prior!==null))
   return {error:'A selected filename was not part of this review. Nothing was saved.'};
  updates.set(card.id,{name:candidate.name,modifiedAt:candidate.modifiedAt,checkedAt:review.checkedAt,source:review.transferredAt===undefined?'folder':'transfer',...(review.transferredAt!==undefined?{transferredAt:review.transferredAt}:{})});
 }
 return {cards:cards.map(card=>updates.has(card.id)?{...card,fileEvidence:updates.get(card.id)}:card),count:updates.size};
}
/** Raw browser File references never leave this synchronous projection. */
export function folderFileMetadata(files:ArrayLike<{name:string;lastModified:number}>):ArrayLike<FileClue>{
 const length=files.length;
 if(!Number.isSafeInteger(length)||length<0||length>FILE_SCAN_LIMIT)return {length};
 return {length,...Object.fromEntries(Array.from({length},(_,i)=>[
  i,{name:files[i].name,modifiedAt:files[i].lastModified},
 ]))};
}
