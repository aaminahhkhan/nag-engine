/** Written personal memories are authored by the user, not photo evidence,
 * verified accomplishments, promise outcomes or a reward entitlement. */
export type AchievementNote=Readonly<{id:string;title:string;note:string;createdAt:string;updatedAt:string}>;
export type AchievementNotes=Readonly<{version:1;owner:string;notes:readonly AchievementNote[]}>;
export type AchievementNoteDraft=Readonly<{title:string;note:string}>;
export const ACHIEVEMENT_NOTES_MAX=500;
const ownerPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idPattern=/^[a-zA-Z0-9-]{1,80}$/;
const iso=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function validateAchievementNoteDraft(draft:AchievementNoteDraft):string|null{
 const title=draft.title.trim(),note=draft.note.trim();
 if(!title||title.length>80||/[\u0000-\u001f\u007f]/.test(title))return 'Give your memory a single-line title of 1–80 characters.';
 if(!note||note.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note))return 'Write a note of 1–500 characters.';
 return null;
}
export function decodeAchievementNotes(raw:string|null,owner:string):AchievementNotes|null{
 if(!ownerPattern.test(owner))return null;
 if(raw===null)return {version:1,owner,notes:[]};
 if(raw.length>800000)return null;
 try{
  const v=JSON.parse(raw);if(!v||Object.keys(v).sort().join(',')!=='notes,owner,version'||v.version!==1||v.owner!==owner||!Array.isArray(v.notes)||v.notes.length>ACHIEVEMENT_NOTES_MAX)return null;
  const seen=new Set<string>(),notes:AchievementNote[]=[];
  for(const n of v.notes){
   if(!n||typeof n!=='object'||Object.keys(n).sort().join(',')!=='createdAt,id,note,title,updatedAt'||typeof n.id!=='string'||!idPattern.test(n.id)||seen.has(n.id)||typeof n.title!=='string'||typeof n.note!=='string'||n.title!==n.title.trim()||n.note!==n.note.trim()||validateAchievementNoteDraft(n)||!iso(n.createdAt)||!iso(n.updatedAt)||n.updatedAt<n.createdAt)return null;
   seen.add(n.id);notes.push({id:n.id,title:n.title,note:n.note,createdAt:n.createdAt,updatedAt:n.updatedAt});
  }
  return {version:1,owner,notes};
 }catch{return null;}
}
export type AchievementNoteReview=Readonly<{owner:string;original:AchievementNotes;draft:AchievementNoteDraft;id:string;mode:'create'|'edit'|'remove'}>;
/** The exact saved archive and selected ID are part of the review. A stale
 * edit or removal never overwrites a peer's newer document. */
export function applyAchievementNoteReview(review:AchievementNoteReview,current:AchievementNotes,owner:string,now:string):{book:AchievementNotes}|{error:string}{
 if(review.owner!==owner||current.owner!==owner||review.original.owner!==owner||JSON.stringify(review.original)!==JSON.stringify(current)||!iso(now)||!idPattern.test(review.id)||!decodeAchievementNotes(JSON.stringify(current),owner))return {error:'Your saved written memories changed. Reload and review again; nothing was overwritten.'};
 const found=current.notes.find(n=>n.id===review.id);
 if(review.mode==='remove'){
  if(!found)return {error:'That written memory is no longer saved.'};
  return {book:{...current,notes:current.notes.filter(n=>n.id!==review.id)}};
 }
 if(review.mode!=='create'&&review.mode!=='edit')return {error:'Choose a valid memory action.'};
 const error=validateAchievementNoteDraft(review.draft);if(error)return {error};
 if(review.mode==='create'&&(found||current.notes.length>=ACHIEVEMENT_NOTES_MAX))return {error:found?'This memory already exists.':'Your written shelf is full. Export or remove a memory before adding another.'};
 if(review.mode==='edit'&&(!found||now<found.createdAt||now<found.updatedAt))return {error:'The memory or device clock changed. Reload before editing.'};
 const next:AchievementNote={id:review.id,title:review.draft.title.trim(),note:review.draft.note.trim(),createdAt:found?.createdAt??now,updatedAt:now};
 return {book:{...current,notes:found?current.notes.map(n=>n.id===found.id?next:n):[next,...current.notes]}};
}
