import {validateAchievementNoteDraft,type AchievementNoteDraft} from '../game/achievementNotes';

/** Explicit written-memory commands only. Casual success, ordinary memory,
 * photo proof, task status and reward requests are deliberately separate. */
export type ChatAchievementMemoryIntent=
 |{kind:'open'}|{kind:'search';term:string}|{kind:'draft';draft:AchievementNoteDraft}|{kind:'clarify'};
const capture=/^(?:please\s+)?(?:(?:save|keep|write|record|log)(?:\s+(?:a|my|this))?\s+(?:written\s+(?:achievement\s+)?memory|achievement\s+memory)|keep\s+this\s+achievement)\b/i;
const browse=/^(?:please\s+)?(?:show|open|browse|view)(?:\s+me)?(?:\s+my)?\s+written\s+memories\b/i;
const find=/^(?:please\s+)?(?:find|search)(?:\s+my)?\s+written\s+memor(?:y|ies)\b/i;
const aiWrapper=/^(?:(?:talk|chat|explain) with local AI|quiz me with local AI)\s*:\s*/i;
const direct=(text:string)=>capture.test(text)||browse.test(text)||find.test(text);
/** Includes explicit AI wrapping so unsent private requests never enter the
 * ordinary saved draft, even when the wrapper itself is invalid. */
export function isPrivateAchievementMemoryText(text:string):boolean{
 const clean=text.trim();return direct(clean)||aiWrapper.test(clean)&&direct(clean.replace(aiWrapper,''));
}
export function isAIWrappedAchievementMemory(text:string):boolean{
 const clean=text.trim();return aiWrapper.test(clean)&&direct(clean.replace(aiWrapper,''));
}
const validNote=(note:string)=>note.length<=500&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note);
export function parseChatAchievementMemory(text:string):ChatAchievementMemoryIntent|null{
 const clean=text.trim(),write=capture.exec(clean),show=browse.exec(clean),search=find.exec(clean);
 if(write){
   const body=clean.slice(write[0].length).trim();
   if(!body||body===':')return {kind:'draft',draft:{title:'',note:''}};
   if(!body.startsWith(':'))return {kind:'clarify'};
   const value=body.slice(1).trim(),fields=value.split('|');
   if(fields.length>2)return {kind:'clarify'};
   // Never invent a title from an authored moment. An unstructured note
   // only pre-fills that note; the user chooses a title in the editor.
   if(fields.length===1)return validNote(value)?{kind:'draft',draft:{title:'',note:value}}:{kind:'clarify'};
   const draft={title:fields[0].trim(),note:fields[1].trim()};
   return validateAchievementNoteDraft(draft)?{kind:'clarify'}:{kind:'draft',draft};
 }
 if(show)return /^[.!?]?$/.test(clean.slice(show[0].length).trim())?{kind:'open'}:{kind:'clarify'};
 if(search){const rest=clean.slice(search[0].length).trim();const term=rest.startsWith(':')?rest.slice(1).trim():'';return term&&term.length<=80&&!/[\u0000-\u001f\u007f]/.test(term)?{kind:'search',term}:{kind:'clarify'};}
 return null;
}
