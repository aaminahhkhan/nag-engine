import { unlockRoomFeature, type ProgressSnapshot, type RoomFeature } from './roomUnlocks';

const familiarEncounter = {
  id: 'familiar-encounter',
  essential: false,
  requirement: { kind: 'trust', minimum: 27 },
} satisfies RoomFeature;

const noDiscoveries: ProgressSnapshot['discoveries'] = new Set<string>();

function hasFamiliarEncounters(trust: number | undefined): boolean {
  return unlockRoomFeature(familiarEncounter, { trust: trust ?? 0, level: 0, discoveries: noDiscoveries }).available;
}

export type RoomSurpriseLedger = { visits: number; shownAtVisit: number; shownOn: string; lastMoment?: RoomMomentKind };
export const emptySurpriseLedger: RoomSurpriseLedger = {visits:0,shownAtVisit:0,shownOn:''};

export type RoomMomentKind = 'mic' | 'window' | 'star' | 'nap';
export type RoomMomentContext = { hour?: number; trust?: number; allowSurprise?: boolean };

export function enterRoomSurprise(before: RoomSurpriseLedger, day: string, characterSeed: string, context:RoomMomentContext={}) {
  const visits = before.visits + 1;
  const seed = [...characterSeed].reduce((sum,c)=>(sum+c.charCodeAt(0))%4,0);
  const eligible = context.allowSurprise !== false && !!day && before.shownOn !== day &&
    (before.shownAtVisit ? visits - before.shownAtVisit >= 8 : visits >= 6 + seed);
  const evening = context.hour !== undefined && (context.hour >= 18 || context.hour < 5);
  const familiar = eligible && hasFamiliarEncounters(context.trust);
  const star = familiar && before.lastMoment && before.lastMoment !== 'star';
  const deepNight = context.hour !== undefined && (context.hour >= 22 || context.hour < 5);
  // The first rainy window stays unchanged. On a later eligible night visit,
  // familiar visitors can instead find X asleep.
  const nap = familiar && deepNight && before.lastMoment === 'window';
  const moment:RoomMomentKind | null = !eligible ? null : nap ? 'nap' : evening ? 'window' : star ? 'star' : 'mic';
  return {
    moment,
    ledger: moment ? {visits,shownAtVisit:visits,shownOn:day,lastMoment:moment} : {...before,visits},
  };
}

export function readSurpriseLedger(raw: string | null): RoomSurpriseLedger {
  try {
    const value = JSON.parse(raw ?? 'null');
    if (value && Number.isSafeInteger(value.visits) && Number.isSafeInteger(value.shownAtVisit) &&
      value.visits >= value.shownAtVisit && value.shownAtVisit >= 0 && typeof value.shownOn === 'string') return value;
  } catch { /* An invalid optional moment must not block the room. */ }
  return emptySurpriseLedger;
}

export function windowMomentLine(trust: number): string {
  return hasFamiliarEncounters(trust) ? 'Stay a minute? I like the quiet better when you’re here.'
    : 'I’m listening to the rain. You can sit, if you like.';
}

// Multiple mounts can share one account's ledger while its previous write is
// still in flight. Keep that read/decision/write ordered without blocking
// another account or waiting to render the encounter.
export function createRoomVisitRecorder(storage: {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}) {
  const pending = new Map<string, Promise<void>>();
  const unsaved = new Map<string, RoomSurpriseLedger>();
  return function record(
    key: string,
    active: () => boolean,
    decide: (before: RoomSurpriseLedger) => RoomSurpriseLedger,
  ): Promise<void> {
    const job = (pending.get(key) ?? Promise.resolve()).then(async () => {
      if (!active()) return;
      const before = unsaved.get(key) ?? readSurpriseLedger(await storage.getItem(key));
      if (!active()) return;
      const next = decide(before);
      try {
        await storage.setItem(key, JSON.stringify(next));
        unsaved.delete(key);
      } catch {
        // The player may already have seen this encounter. Remember the
        // change for this session and persist it with the next active visit.
        unsaved.set(key, next);
      }
    }).catch(() => {
      // A failed read must not overwrite a ledger we could not load.
    });
    pending.set(key, job);
    void job.then(() => {
      if (pending.get(key) === job) pending.delete(key);
    });
    return job;
  };
}
