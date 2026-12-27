import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {isMemoryManagementText,type MemoryEntry,type MemoryScope} from './memory';
import {sameMemoryNote} from './memorySyncPolicy';
export type MemoryManagementRequest={action:'forget'|'pause';text:string;scope?:MemoryScope};
export type MemoryManagementIntent={kind:'review';request:MemoryManagementRequest}|{kind:'clarify'};
export type MemoryManagementSeed={owner:string;day:string;zone:string;request:MemoryManagementRequest;snapshot:string;choices:MemoryEntry[]};
const norm=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');
const scopeAllowed=(v:unknown):v is MemoryScope=>['study','routine','rest'].includes(v as MemoryScope);
/** Commands are deliberately explicit, including malformed prefixes so
 * typed private note text cannot enter regular chat or a local model. */
export function parseMemoryManagement(text:string):MemoryManagementIntent|null{
 if(!isMemoryManagementText(text))return null;
 const match=/^(?:please\s+)?(forget\s+(?:memory|saved note)|pause\s+memory(?:\s+in\s+chat)?|stop\s+using\s+memory)(?:\s+for\s+(study|routine|rest))?\s*:\s*([\s\S]+)$/i.exec(text.trim());
 if(!match)return {kind:'clarify'};
 const value=match[3].trim(),scope=match[2]?.toLowerCase();
 if(!value||value.length>180||scope!==undefined&&!scopeAllowed(scope))return {kind:'clarify'};
 return {kind:'review',request:{action:/^forget/i.test(match[1])?'forget':'pause',text:value,...(scope?{scope:scope as MemoryScope}:{})}};
}
export function memoryManagementChoices(entries:readonly MemoryEntry[],request:MemoryManagementRequest):MemoryEntry[]{
 if(!request.text.trim()||request.text.length>180||!['forget','pause'].includes(request.action)||request.scope!==undefined&&!scopeAllowed(request.scope)||new Set(entries.map(n=>n.id)).size!==entries.length)return [];
 // Exact normalized text, never a fuzzy/topic match. Expired and private
 // notes can be forgotten. Expired-but-enabled notes can be paused too.
 return entries.filter(n=>norm(n.text)===norm(request.text)&&(!request.scope||n.scope===request.scope)&&(request.action==='forget'||n.useInChat))
   .slice().sort((a,b)=>a.scope.localeCompare(b.scope)||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
}
export function makeMemoryManagementSeed(entries:MemoryEntry[],request:MemoryManagementRequest,owner:string,day:string,zone:string):MemoryManagementSeed|null{
 const choices=memoryManagementChoices(entries,request);
 if(!owner||!validProjectDate(day)||!validLifeQuestTimezone(zone)||!choices.length||choices.length>8)return null;
 return {owner,day,zone,request,snapshot:JSON.stringify(entries),choices};
}
export function verifyMemoryManagement(seed:MemoryManagementSeed,entries:MemoryEntry[],owner:string,day:string,zone:string):boolean{
 if(seed.owner!==owner||seed.day!==day||seed.zone!==zone||seed.snapshot!==JSON.stringify(entries))return false;
 const exact=makeMemoryManagementSeed(entries,seed.request,owner,day,zone);
 return !!exact&&JSON.stringify(exact.choices)===JSON.stringify(seed.choices);
}
export function applyMemoryManagement(seed:MemoryManagementSeed,selected:MemoryEntry,entries:MemoryEntry[],owner:string,day:string,zone:string):MemoryEntry[]|null{
 if(!verifyMemoryManagement(seed,entries,owner,day,zone)||!seed.choices.some(n=>n.id===selected.id&&sameMemoryNote(n,selected)))return null;
 const actual=entries.find(n=>n.id===selected.id);
 if(!actual||!sameMemoryNote(actual,selected))return null;
 // Consent-only edit preserves chronological priority, rest buffer and
 // expiry. Device storage owns managed cloud-copy detachment; no sync call.
 return seed.request.action==='forget'?entries.filter(n=>n.id!==actual.id):entries.map(n=>n.id===actual.id?{...n,useInChat:false}:n);
}
