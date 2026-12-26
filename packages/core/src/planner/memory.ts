import { validProjectDate } from './projects';

export type MemoryScope = 'study' | 'routine' | 'rest';
export type MemoryDraft = { text:string; scope:MemoryScope };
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
  if (!validProjectDate(today)) return 'unavailable';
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
  const match=/^remember(?: for (study|routine|rest)\s*:\s*| that\s+|\s*:\s*)(.+)$/i.exec(message.trim());
  if(!match) return null;
  return {scope:(match[1]?.toLowerCase() ?? 'routine') as MemoryScope,text:match[2].trim()};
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
