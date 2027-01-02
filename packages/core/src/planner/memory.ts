import { validProjectDate } from './projects';

export const MEMORY_SCOPES = ['study','routine','rest','personal'] as const;
export type MemoryScope = typeof MEMORY_SCOPES[number];
export function isMemoryScope(value:unknown):value is MemoryScope {return MEMORY_SCOPES.some(scope=>scope===value);}
export type MemoryDraft = { text:string; scope:MemoryScope };
export type MemoryCaptureReview=MemoryDraft|{drafts:MemoryDraft[]};
export const MAX_MEMORY_BATCH=8;
export type MemoryKind = 'preference' | 'commitment' | 'temporary';
export interface MemoryEntry {
  id: string;
  text: string;
  scope: MemoryScope;
  kind: MemoryKind;
  updatedAt: string;
  expiresOn: string | null;
  useInChat: boolean;
  plannerRestMinutes?: number;
}

export function validateMemoryEntry(entry: MemoryEntry, today: string): string | null {
  if (!isMemoryScope(entry.scope)) return 'Choose a valid memory category.';
  if (!entry.text.trim() || entry.text.trim().length > 180) return 'Enter a note of up to 180 characters.';
  if (entry.kind === 'temporary' && (!entry.expiresOn || !validProjectDate(entry.expiresOn) || entry.expiresOn < today)) {
    return 'Temporary notes need an expiry date of today or later (YYYY-MM-DD).';
  }
  if (entry.plannerRestMinutes !== undefined && (entry.scope !== 'rest' || entry.kind === 'commitment' ||
      !Number.isInteger(entry.plannerRestMinutes) || entry.plannerRestMinutes < 1 || entry.plannerRestMinutes > 120)) {
    return 'Enter a rest preference of 1 to 120 minutes, or leave it blank.';
  }
  return null;
}

/** One classification for the device-library filters and X's recall. An
 * unverified date cannot make a temporary note current. */
export type MemoryNoteStatus = 'chat'|'private'|'expired'|'unavailable';
export function memoryNoteStatus(entry:MemoryEntry,today:string):MemoryNoteStatus {
  if (!validProjectDate(today)||!isMemoryScope(entry.scope)) return 'unavailable';
  if (entry.kind==='temporary') {
    if (!entry.expiresOn || !validProjectDate(entry.expiresOn)) return 'unavailable';
    if (entry.expiresOn<today) return 'expired';
  }
  return entry.useInChat?'chat':'private';
}

export function selectMemory(entries: readonly MemoryEntry[], scope: MemoryScope|'all', today: string): MemoryEntry[] {
  return entries.filter(entry => memoryNoteStatus(entry,today)==='chat' && (scope==='all' || entry.scope === scope)).slice().sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
}

export function draftMemoryFromChat(message: string): MemoryDraft | null {
  const match=/^(?:please\s+)?remember(?: for (study|routine|rest|personal)\s*:\s*| that\s+|\s*:\s*)(.+)$/i.exec(message.trim());
  if(!match) return null;
  return {scope:(match[1]?.toLowerCase() ?? 'routine') as MemoryScope,text:match[2].trim()};
}

/** A memory request is private even while still being typed or malformed.
 * It never needs to enter the optional device chat transcript or a model. */
export function isMemoryManagementText(text:string):boolean{
  return /^\s*(?:please\s+)?(?:forget\s+(?:memory|saved note)|pause\s+memory|stop\s+using\s+memory)(?:\b|$)/i.test(text);
}
export function isPrivateMemoryText(text:string):boolean{
  return /^\s*(?:please\s+)?remember(?:\b|$)/i.test(text)||isMemoryManagementText(text);
}
export function privateMemoryHistoryDraft(text:string):string{
  return isPrivateMemoryText(text)?'':text;
}

/** Only explicit, separated memory clauses become a batch. Mixed or
 * incomplete requests are refused as a whole, not partially interpreted. */
export function draftMemoryBatchFromChat(message:string):{drafts:MemoryDraft[]}|{clarify:true}|null{
  const clean=message.trim();
  if(!isPrivateMemoryText(clean))return null;
  const grouped=/^(?:please\s+)?remember these\s*:\s*/i.exec(clean);
  if(!grouped&&!/[;\n]\s*(?:please\s+)?remember\b/i.test(clean))return null;
  const parts=(grouped?clean.slice(grouped[0].length):clean).split(/[;\n]/).map(part=>part.trim());
  if(parts.length<2||parts.length>MAX_MEMORY_BATCH||parts.some(part=>!part))return {clarify:true};
  const drafts=parts.map(part=>{
    if(grouped){const match=/^(study|routine|rest|personal)\s*:\s*(.+)$/i.exec(part);
      return match?{scope:match[1].toLowerCase() as MemoryScope,text:match[2].trim()}:null;}
    return draftMemoryFromChat(part);
  });
  if(drafts.some(draft=>!draft||!draft.text||draft.text.length>180))return {clarify:true};
  return {drafts:drafts as MemoryDraft[]};
}

/** A batch only adds explicitly reviewed preferences; it has no task,
 * reminder, expiry or planner-buffer side effects. A conflicting existing
 * note requires individual review instead of guessing consent or overwriting. */
export function saveMemoryBatch(entries:MemoryEntry[],inputs:readonly MemoryEntry[],today:string):
 {entries:MemoryEntry[];saved:number;duplicates:number}|{error:string}{
  if(!validProjectDate(today)||inputs.length<1||inputs.length>MAX_MEMORY_BATCH)return {error:'Choose 1 to 8 notes on a verified profile day.'};
  if(new Set(inputs.map(note=>note.id)).size!==inputs.length)return {error:'These draft identities overlap. Start a fresh review.'};
  let next=entries,saved=0,duplicates=0;
  for(const input of inputs){
    if(!input.id||entries.some(note=>note.id===input.id)||!isMemoryScope(input.scope)||
      input.kind!=='preference'||input.expiresOn!==null||input.plannerRestMinutes!==undefined||
      typeof input.useInChat!=='boolean'||!Number.isFinite(Date.parse(input.updatedAt)))return {error:'A draft is no longer valid. Review the notes again.'};
    const error=validateMemoryEntry(input,today);if(error)return {error};
    const text=input.text.trim();
    const matching=next.filter(note=>note.scope===input.scope&&note.text.trim()===text);
    if(matching.some(note=>note.kind!==input.kind||note.expiresOn!==null||note.plannerRestMinutes!==undefined||note.useInChat!==input.useInChat))
      return {error:'A matching note has different settings. Edit that saved note individually, or exclude this draft.'};
    if(matching.length){duplicates++;continue;}
    next=[...next,{...input,text}];saved++;
  }
  return {entries:next,saved,duplicates};
}

export function saveMemoryEntry(
  entries: MemoryEntry[], input:MemoryEntry, today:string,
): {entries:MemoryEntry[];outcome:'saved'|'duplicate'} | {error:string} {
  const error=validateMemoryEntry(input,today);
  if(error)return {error};
  const entry={...input,text:input.text.trim(),expiresOn:input.kind==='temporary'?input.expiresOn:null};
  if(entries.some(item=>item.id===entry.id)) {
    return {entries:entries.map(item=>item.id===entry.id?entry:item),outcome:'saved'};
  }
  const same=entries.some(item=>item.scope===entry.scope&&item.kind===entry.kind&&
    item.text===entry.text&&item.expiresOn===entry.expiresOn&&item.useInChat===entry.useInChat&&item.plannerRestMinutes===entry.plannerRestMinutes);
  return same?{entries,outcome:'duplicate'}:{entries:[...entries,entry],outcome:'saved'};
}

export function plannerRestPreferenceNote(entries: readonly MemoryEntry[], today: string): MemoryEntry|undefined {
  if (!validProjectDate(today)) return undefined;
  const active = entries.filter(entry=>entry.scope==='rest' && entry.kind!=='commitment' &&
    entry.plannerRestMinutes !== undefined && !validateMemoryEntry(entry,today));
  return active.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
}

export function plannerRestPreference(entries: readonly MemoryEntry[], today: string): number {
  return plannerRestPreferenceNote(entries,today)?.plannerRestMinutes ?? 0;
}

/** Topic recall is a local, literal lookup; it neither interprets a note as an
 * instruction nor uses private/expired notes to infer or rank any answer. */
export type MemoryTopicIntent={kind:'topic';query:string}|{kind:'clarify'};
const topicStopWords=new Set(['my','the','a','an','about','of','for','and','to','in','on','i','me']);
const topicAliases:Record<string,string>={exams:'exam',prep:'preparation',projects:'project',tasks:'task',classes:'class',notes:'note',subjects:'subject'};
const topicWords=(text:string)=>(text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]).filter(word=>!topicStopWords.has(word)).map(word=>Object.prototype.hasOwnProperty.call(topicAliases,word)?topicAliases[word]:word);
export function parseMemoryTopicIntent(message:string):MemoryTopicIntent|null{
 const clean=message.trim().replace(/\s+/g,' ').replace(/[.?!]+$/,'');
 const match=/^(?:what do you remember about|find (?:my |the )?saved (?:notes|memories) (?:about|on))\s+(.+)$/i.exec(clean);
 if(!match)return null;
 const query=match[1].replace(/^(?:my|the)\s+/i,'').trim();
 if(/^what do you remember/i.test(clean)&&/^(?:me|study|routine|rest|personal(?: preferences| context)?|interests)$/i.test(query))return null;
 const terms=topicWords(query);
 if(query.length>80||!terms.length||terms.length>8||!/^[\p{L}\p{N}\s'’\-]+$/u.test(query))return {kind:'clarify'};
 return {kind:'topic',query};
}
export function selectTopicMemory(entries:readonly MemoryEntry[],query:string,today:string):{notes:MemoryEntry[];total:number}{
 const terms=[...new Set(topicWords(query))];
 if(!validProjectDate(today)||!terms.length||terms.length>8||query.length>80||!/^[\p{L}\p{N}\s'’\-]+$/u.test(query))return {notes:[],total:0};
 const matches=entries.filter(entry=>memoryNoteStatus(entry,today)==='chat').map(entry=>{
  const words=topicWords(entry.text),wordSet=new Set(words);
  return {entry,match:terms.every(term=>wordSet.has(term)),phrase:(' '+words.join(' ')+' ').includes(' '+terms.join(' ')+' ')};
 }).filter(item=>item.match).sort((a,b)=>Number(b.phrase)-Number(a.phrase)||b.entry.updatedAt.localeCompare(a.entry.updatedAt)||a.entry.id.localeCompare(b.entry.id));
 return {notes:matches.slice(0,3).map(item=>item.entry),total:matches.length};
}
export type MemoryRecallSeed={owner:string;day:string;zone:string;note:MemoryEntry};


/** Consent-only edit: preserve authored text, expiry, and chronology (especially
 * the latest active rest rule). Expired notes also lose chat consent, so
 * changing a calendar or later extending a date cannot resume it silently. */
export function disableDeviceChatMemory(entries: MemoryEntry[]): MemoryEntry[] {
  return entries.some(entry=>entry.useInChat)
    ? entries.map(entry=>entry.useInChat?{...entry,useInChat:false}:entry)
    : entries;
}
