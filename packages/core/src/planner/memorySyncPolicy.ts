import { validateMemoryEntry, type MemoryEntry } from './memory';
import { validProjectDate } from './projects';

// Isolated policy model. No client/network integration and no storage side effects.
// A storage adapter must supply the authenticated owner and apply writes atomically.
export type MemorySyncState = {
  ownerId: string;
  revision: number;
  enabled: boolean;
  notes: readonly MemoryEntry[];
};
export type MemorySyncCommand =
  | { kind: 'enable'; reviewedRevision: number }
  | { kind: 'replace'; reviewedRevision: number; selectedNotes: readonly MemoryEntry[] }
  | { kind: 'disable' };
type MemorySyncError = 'forbidden' | 'stale_review' | 'not_enabled' | 'invalid_selection';

function allowed(state: MemorySyncState, authenticatedOwner: string | null) {
  return !!authenticatedOwner && state.ownerId === authenticatedOwner;
}

function currentNote(note: MemoryEntry, today: string): boolean {
  return validProjectDate(today) && (
    note.kind !== 'temporary' || (!!note.expiresOn && validProjectDate(note.expiresOn) && note.expiresOn >= today)
  );
}

function safeNote(note: MemoryEntry): MemoryEntry {
  return {
    id: note.id, text: note.text.trim(), scope: note.scope, kind: note.kind,
    updatedAt: note.updatedAt, expiresOn: note.kind === 'temporary' ? note.expiresOn : null,
    useInChat: note.useInChat,
    ...(note.plannerRestMinutes === undefined ? {} : { plannerRestMinutes: note.plannerRestMinutes }),
  };
}

export function readMemorySync(state: MemorySyncState, authenticatedOwner: string | null, today: string) {
  if (!allowed(state, authenticatedOwner)) return null;
  return {
    revision: state.revision, enabled: state.enabled,
    notes: state.enabled ? state.notes.filter(note => currentNote(note, today)).map(safeNote) : [],
  };
}

export function applyMemorySync(
  state: MemorySyncState, authenticatedOwner: string | null, today: string, command: MemorySyncCommand,
): { state: MemorySyncState } | { error: MemorySyncError } {
  if (!allowed(state, authenticatedOwner)) return { error: 'forbidden' };
  const revision = state.revision + 1;
  // Revocation is safe even from an older device: erase notes and invalidate every old draft.
  if (command.kind === 'disable') return { state: { ...state, revision, enabled: false, notes: [] } };
  if (command.reviewedRevision !== state.revision) return { error: 'stale_review' };
  if (command.kind === 'enable') return {
    state: state.enabled ? state : { ...state, revision, enabled: true, notes: [] },
  };
  if (!state.enabled) return { error: 'not_enabled' };
  if (!validProjectDate(today) || command.selectedNotes.length > 50) return { error: 'invalid_selection' };

  const ids = new Set<string>();
  const notes: MemoryEntry[] = [];
  for (const note of command.selectedNotes) {
    if (!note || typeof note.id !== 'string' || !/^[a-zA-Z0-9_-]{1,96}$/.test(note.id) || ids.has(note.id) ||
        typeof note.text !== 'string' || typeof note.useInChat !== 'boolean' ||
        !['study', 'routine', 'rest'].includes(note.scope) || !['preference', 'commitment', 'temporary'].includes(note.kind) ||
        typeof note.updatedAt !== 'string' || !Number.isFinite(Date.parse(note.updatedAt)) ||
        !currentNote(note, today) || validateMemoryEntry(note, today)) {
      return { error: 'invalid_selection' };
    }
    ids.add(note.id);
    notes.push(safeNote(note));
  }
  return { state: { ...state, revision, notes } };
}

export type MemorySyncView = Readonly<{revision:number;enabled:boolean;notes:readonly MemoryEntry[]}>;

/** Decode the actual server response without silently discarding malformed
 * records, since a later reviewed replacement must never erase hidden data. */
export function parseMemorySyncView(value:unknown,today:string):MemorySyncView|null{
  if(!value||typeof value!=='object'||!validProjectDate(today))return null;
  const v=value as Record<string,unknown>;
  if(typeof v.revision!=='number'||!Number.isSafeInteger(v.revision)||v.revision<0||
    typeof v.enabled!=='boolean'||!Array.isArray(v.notes)||v.notes.length>50||
    (!v.enabled&&v.notes.length>0))return null;
  const notes:MemoryEntry[]=[];
  const ids=new Set<string>();
  for(const raw of v.notes){
    if(!raw||typeof raw!=='object')return null;
    const n=raw as MemoryEntry;
    if(typeof n.id!=='string'||!/^[a-zA-Z0-9_-]{1,96}$/.test(n.id)||ids.has(n.id)||
      typeof n.text!=='string'||!['study','routine','rest'].includes(n.scope)||
      !['preference','commitment','temporary'].includes(n.kind)||typeof n.useInChat!=='boolean'||
      typeof n.updatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(n.updatedAt)||
      !Number.isFinite(Date.parse(n.updatedAt))||(n.expiresOn!==null&&typeof n.expiresOn!=='string'))return null;
    if(validateMemoryEntry(n,today))return null;
    ids.add(n.id);notes.push(safeNote(n));
  }
  return {revision:v.revision,enabled:v.enabled,notes};
}

export function sameMemoryNote(a:MemoryEntry,b:MemoryEntry){
  return JSON.stringify(safeNote(a))===JSON.stringify(safeNote(b));
}

/** Imported choices are explicit, including same-ID replacements. Untouched
 * device entries, even expired records, are retained exactly. */
export function importReviewedMemory(device:readonly MemoryEntry[],selected:readonly MemoryEntry[],today:string):
  {entries:MemoryEntry[]}|{error:'invalid_selection'}{
  const checked=applyMemorySync({ownerId:'local',revision:0,enabled:true,notes:[]},'local',today,
    {kind:'replace',reviewedRevision:0,selectedNotes:selected});
  if('error' in checked)return {error:'invalid_selection'};
  const incoming=new Map(checked.state.notes.map(note=>[note.id,note]));
  const entries=device.map(note=>incoming.get(note.id)??note);
  for(const note of checked.state.notes){
    if(!device.some(current=>current.id===note.id))entries.push(note);
  }
  return {entries};
}

/** Editing a shared copy locally creates an independent note. */
export function retainManagedMemory(before:readonly MemoryEntry[],after:readonly MemoryEntry[],managedIds:readonly string[]):string[]{
  return managedIds.filter(id=>{
    const old=before.find(note=>note.id===id),next=after.find(note=>note.id===id);
    return !!old&&!!next&&sameMemoryNote(old,next);
  });
}

export function importManagedMemory(device:readonly MemoryEntry[],managedIds:readonly string[],
  selected:readonly MemoryEntry[],today:string):{entries:MemoryEntry[];managedIds:string[]}|{error:'invalid_selection'}{
  const reviewed=importReviewedMemory(device,selected,today);
  if('error' in reviewed)return reviewed;
  const imported=selected.filter(note=>{
    const existing=device.find(value=>value.id===note.id);
    // Don't relabel identical independently-authored notes as removable copies.
    return !existing||!sameMemoryNote(existing,note)||managedIds.includes(note.id);
  }).map(note=>note.id);
  return {entries:reviewed.entries,managedIds:[...new Set([...managedIds,...imported])]};
}

/** A revocation, deletion or change removes only the previous imported copy.
 * The independently-authored device record is never removed by cloud state. */
export function reconcileManagedMemory(device:readonly MemoryEntry[],managedIds:readonly string[],view:MemorySyncView){
  const obsolete=new Set(managedIds.filter(id=>{
    const local=device.find(note=>note.id===id);
    const remote=view.enabled?view.notes.find(note=>note.id===id):undefined;
    return !local||!remote||!sameMemoryNote(local,remote);
  }));
  return {entries:device.filter(note=>!obsolete.has(note.id)),managedIds:managedIds.filter(id=>!obsolete.has(id)),removed:obsolete.size};
}
