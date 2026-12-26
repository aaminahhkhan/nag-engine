/** Pure, review-first whole-life schedule proposal. No data writes or medication advice. */
export type LifeDomain = 'food' | 'hydration' | 'medication' | 'supplement' | 'work' | 'study' | 'exam' | 'learning' | 'prayer' | 'rest' | 'personal';
export type LifeItem = {
  id: string; title: string; domain: LifeDomain; durationMinutes: number;
  priority: 1 | 2 | 3 | 4 | 5;
  flexibility: 'fixed' | 'flexible';
  startAt?: string; completed?: boolean;
};
export type LifeSlot = { id: string; title: string; domain: LifeDomain; startAt: string; endAt: string; fixed: boolean };
export type LifeConflict = { kind: 'overlap'; ids: [string, string] } | { kind: 'outside'; id: string };
export type LifePlan = { slots: LifeSlot[]; unscheduled: string[]; conflicts: string[]; conflictDetails: LifeConflict[]; requiresApproval: true };
const minute = 60000;
const toMs = (iso: string): number => {
  const value = Date.parse(iso);
  if (!Number.isFinite(value)) throw new Error('Invalid ISO date: ' + iso);
  return value;
};
export function proposeLifeDay(items: LifeItem[], dayStart: string, dayEnd: string, bufferMinutes = 10, options: { fitNotBefore?: string; fitNotAfter?: string; bufferBeforeBusy?: boolean } = {}): LifePlan {
  const start = toMs(dayStart), end = toMs(dayEnd);
  if (end <= start) throw new Error('Day end must follow start');
  if (!Number.isFinite(bufferMinutes) || bufferMinutes < 0) throw new Error('Invalid buffer');
  const fitStart = options.fitNotBefore ? Math.max(start, toMs(options.fitNotBefore)) : start;
  const fitEnd = options.fitNotAfter ? Math.min(end, toMs(options.fitNotAfter)) : end;
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.id || seen.has(item.id)) throw new Error('Missing or duplicate life item id');
    seen.add(item.id);
    if (!Number.isFinite(item.durationMinutes) || item.durationMinutes <= 0) throw new Error('Invalid duration for ' + item.id);
    if (item.flexibility === 'fixed' && !item.startAt) throw new Error('Fixed item needs a startAt: ' + item.id);
  }
  const active = items.filter(item => !item.completed);
  const fixed = active.filter(item => item.flexibility === 'fixed').map(item => {
    const at = toMs(item.startAt!);
    return { item, at, until: at + item.durationMinutes * minute };
  }).sort((a,b) => a.at - b.at || a.item.id.localeCompare(b.item.id));
  const conflicts: string[] = [];
  const conflictDetails: LifeConflict[] = [];
  let latestEnding: (typeof fixed)[number] | undefined;
  for (const f of fixed) {
    if (f.at < start || f.until > end) {
      conflicts.push('Fixed item outside day: ' + f.item.id);
      conflictDetails.push({ kind: 'outside', id: f.item.id });
    }
    if (latestEnding && f.at < latestEnding.until) {
      conflicts.push('Fixed items overlap: ' + latestEnding.item.id + ', ' + f.item.id);
      conflictDetails.push({ kind: 'overlap', ids: [latestEnding.item.id, f.item.id] });
    }
    if (!latestEnding || f.until > latestEnding.until) latestEnding = f;
  }
  const slots: LifeSlot[] = fixed.map(({item,at,until}) => ({
    id:item.id, title:item.title, domain:item.domain, startAt:new Date(at).toISOString(),
    endAt:new Date(until).toISOString(), fixed:true
  }));
  const occupied = fixed.map(({at,until}) => ({at,until})).sort((a,b) => a.at-b.at);
  const unscheduled: string[] = [];
  const flexible = active.filter(item => item.flexibility === 'flexible')
    .sort((a,b) => b.priority-a.priority || a.id.localeCompare(b.id));
  for (const item of flexible) {
    const length = item.durationMinutes * minute;
    let cursor = fitStart;
    let found: number | undefined;
    for (const block of [...occupied, {at:fitEnd,until:fitEnd, boundary:true}]) {
      const beforeBuffer=options.bufferBeforeBusy&&!('boundary' in block)?bufferMinutes*minute:0;
      if (cursor + length <= Math.min(block.at-beforeBuffer, fitEnd)) { found = cursor; break; }
      cursor = Math.max(cursor, block.until + bufferMinutes * minute);
    }
    if (found === undefined) { unscheduled.push(item.id); continue; }
    slots.push({id:item.id,title:item.title,domain:item.domain,
      startAt:new Date(found).toISOString(),endAt:new Date(found+length).toISOString(),fixed:false});
    occupied.push({at:found,until:found+length});
    occupied.sort((a,b)=>a.at-b.at);
  }
  slots.sort((a,b)=>a.startAt.localeCompare(b.startAt) || a.id.localeCompare(b.id));
  return { slots, unscheduled, conflicts, conflictDetails, requiresApproval:true };
}
