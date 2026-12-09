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
