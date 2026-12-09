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

export function readPaperStarMemory(raw: string | null): PaperStarMemory {
  try {
    const v = JSON.parse(raw ?? 'null');
    if (v && typeof v.teaserSeen === 'boolean' && Array.isArray(v.kept)) return {
      teaserSeen: v.teaserSeen,
      kept: [...new Set<string>(v.kept.filter((key: unknown): key is string =>
        typeof key === 'string' && (encounterPattern.test(key) || invitedPattern.test(key))))],
    };
  } catch { /* Optional collection must not prevent the room opening. */ }
  return emptyPaperStarMemory;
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
