export const paperStarJarItem = {
  id: 'star_jar', name: 'Paper star jar', icon: '✦', cost: 30,
  detail: 'A glass jar for the stars X folds. It goes on the Keepsake shelf.',
} as const;

export type PaperStarMemory = Readonly<{ teaserSeen: boolean; kept: readonly string[] }>;
export type PaperStarOrigin = { kind: 'natural' | 'invited'; id: string } | { kind: 'replay' };
export type PaperStarScene = 'teaser' | 'fold' | 'replay' | 'skip';

export const emptyPaperStarMemory: PaperStarMemory = Object.freeze({ teaserSeen: false, kept: Object.freeze([]) });
const invitedPattern = /^fold:\d{4}-\d{2}-\d{2}$/;
const encounterPattern = /^\d{4}-\d{2}-\d{2}:[1-9]\d{0,9}$/;

export function paperStarStorageKey(account: string): string | null {
  return account ? '@lifequest/paper-star-jar/v1/' + encodeURIComponent(account) : null;
}

function parseMemory(raw: string | null, strict: boolean): PaperStarMemory | null {
  if (raw === null) return emptyPaperStarMemory;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || !('teaserSeen' in value)
      || typeof value.teaserSeen !== 'boolean' || !('kept' in value) || !Array.isArray(value.kept)) return null;
    const ids = value.kept.filter((id: unknown): id is string =>
      typeof id === 'string' && (encounterPattern.test(id) || invitedPattern.test(id)));
    if (strict && ids.length !== value.kept.length) return null;
    return { teaserSeen: value.teaserSeen, kept: [...new Set(ids)] };
  } catch {
    return null;
  }
}

export function readPaperStarMemory(raw: string | null): PaperStarMemory {
  return parseMemory(raw, false) ?? emptyPaperStarMemory;
}

/** Distinguish a new jar from unreadable saved bytes before changing storage. */
export function readWritablePaperStarMemory(raw: string | null): PaperStarMemory | null {
  return parseMemory(raw, true);
}

export function paperStarScene(ownsJar: boolean, memory: PaperStarMemory, origin: PaperStarOrigin): PaperStarScene {
  if (origin.kind === 'replay') return ownsJar ? 'replay' : 'teaser';
  if (origin.kind === 'invited') return ownsJar && invitedPattern.test(origin.id) && !memory.kept.includes(origin.id) ? 'fold' : 'skip';
  if (ownsJar) return 'fold';
  return memory.teaserSeen ? 'skip' : 'teaser';
}

export function markPaperStarTeaser(before: PaperStarMemory, origin: PaperStarOrigin): PaperStarMemory {
  if (origin.kind !== 'natural' || before.teaserSeen) return before;
  return { ...before, teaserSeen: true };
}

export function keepPaperStar(before: PaperStarMemory, ownsJar: boolean, origin: PaperStarOrigin): PaperStarMemory {
  if (!ownsJar || origin.kind === 'replay' || !(origin.kind === 'natural' ? encounterPattern : invitedPattern).test(origin.id) || before.kept.includes(origin.id)) return before;
  return { ...before, kept: [...before.kept, origin.id] };
}

/** One invited fold per profile date. Natural finds still use distinct encounter IDs. */
export function invitedPaperStar(day:string,memory:PaperStarMemory):Extract<PaperStarOrigin,{id:string}>|null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(day+'T00:00:00.000Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==day) return null;
  const id='fold:'+day;
  return memory.kept.includes(id) ? null : {kind:'invited',id};
}
