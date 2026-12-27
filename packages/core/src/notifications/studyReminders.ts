import { validProjectDate, type ProjectCard } from '../planner/projects';
import {playerCompanion,type PlayerCompanionId} from '../game/playerCompanion';
export type StudyReminderItem={id:string;at:Date;companion?:PlayerCompanionId};

export function validReminderTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();
const DAY_MS = 24 * 60 * 60_000;

function formattedWallMs(at: number, formatter: Intl.DateTimeFormat): number {
  const parts = Object.fromEntries(formatter.formatToParts(at).map(part => [part.type, part.value]));
  return Date.parse(parts.year.padStart(4, '0') + '-' + parts.month + '-' + parts.day +
    'T' + (parts.hour === '24' ? '00' : parts.hour) + ':' + parts.minute + ':' + parts.second + 'Z');
}

function wallFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    zoneFormatters.set(timeZone, formatter);
  }
  return formatter;
}

function wallInstants(wall: number, formatter: Intl.DateTimeFormat): number[] {
  const offsets = new Set([wall - DAY_MS, wall, wall + DAY_MS]
    .map(at => formattedWallMs(at, formatter) - at));
  return [...offsets].map(offset => wall - offset)
    .filter(at => Number.isFinite(at) && formattedWallMs(at, formatter) === wall)
    .sort((a, b) => a - b);
}

/** Saved dates and times are wall time in the profile zone, not the device zone. */
export function studyReminderDate(day: string, time: string, timeZone: string): Date | null {
  if (!validProjectDate(day) || !validReminderTime(time) || !timeZone) return null;
  try {
    // Reject skipped wall times; prefer the earlier instant in a repeated hour.
    const instants = wallInstants(Date.parse(day + 'T' + time + ':00Z'), wallFormatter(timeZone));
    return instants.length ? new Date(instants[0]) : null;
  } catch {
    // Never silently schedule an alarm in the device zone.
    return null;
  }
}

export function uniqueWallTimeDate(day:string,time:string,timeZone:string):Date|null{
  if(!validProjectDate(day)||!validReminderTime(time)||!timeZone)return null;
  try{
    const candidates=wallInstants(Date.parse(day+'T'+time+':00Z'),wallFormatter(timeZone));
    return candidates.length===1?new Date(candidates[0]):null;
  }catch{return null;}
}

/** Scope exact wall-clock reuse to a single review. Do not share private
 * schedule data or mutable Date objects across accounts or review calls.
 * Reuse null too: a repeated/skipped clock must stay unavailable. */
export type UniqueWallTimeResolver=typeof uniqueWallTimeDate;
export function scopedUniqueWallTimeResolver():UniqueWallTimeResolver{
 const cache=new Map<string,number|null>();
 const maxEntries=4096;
 return (day,time,zone)=>{
  const key=JSON.stringify([day,time,zone]);
  if(!cache.has(key)){
   if(cache.size>=maxEntries)cache.clear();
   cache.set(key,uniqueWallTimeDate(day,time,zone)?.getTime()??null);
  }
  const instant=cache.get(key)!;
  return instant===null?null:new Date(instant);
 };
}

export type QuickTaskTime =
  | { time: string; at: number; day: string }
  | { error: 'tomorrow' | 'ambiguous' | 'invalid' };

/** Quick Add saves today's wall minute only. Never silently pick yesterday or a repeated hour. */
export function quickTaskTime(now: Date, timeZone: string): QuickTaskTime {
  if (!timeZone || !Number.isFinite(now.getTime())) return { error: 'invalid' };
  try {
    const formatter = wallFormatter(timeZone);
    const at = Math.floor((now.getTime() + 120_000) / 60_000) * 60_000;
    const today = new Date(formattedWallMs(now.getTime(), formatter)).toISOString().slice(0, 10);
    const wall = formattedWallMs(at, formatter);
    const label = new Date(wall).toISOString();
    if (label.slice(0, 10) !== today) return { error: 'tomorrow' };
    const instants = wallInstants(wall, formatter);
    if (instants.length !== 1 || instants[0] !== at) return { error: 'ambiguous' };
    return { time: label.slice(11, 16), at, day: today };
  } catch {
    return { error: 'invalid' };
  }
}

export function computeStudyReminderPlan(
  cards: readonly ProjectCard[], userId: string, now: Date,
  settings: {enabled: boolean; timeZone: string; quietStart?: string | null; quietEnd?: string | null;companion?: PlayerCompanionId|null},
) {
  const { enabled, timeZone, quietStart, quietEnd } = settings;
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const items: StudyReminderItem[] = [];
  const companion=playerCompanion(settings.companion)?.id;
  let quietCount = 0;
  for (const card of cards) {
    if (card.kind !== 'exam' || card.archived || card.completed) continue;
    for (const session of card.studyPlan?.sessions ?? []) {
      if (session.complete || !session.reminderTime) continue;
      if(session.plannedTime&&session.plannedTime!==session.reminderTime)continue;
      const at = (session.plannedTime?uniqueWallTimeDate:studyReminderDate)(session.day, session.reminderTime, timeZone);
      if (!at || at <= now) continue;
      if (!enabled) continue;
      if (quietStart && quietEnd && validReminderTime(quietStart) && validReminderTime(quietEnd)) {
        const start = minutes(quietStart), end = minutes(quietEnd), atMinute = minutes(session.reminderTime);
        const quiet = start <= end ? atMinute >= start && atMinute < end : atMinute >= start || atMinute < end;
        if (quiet) { quietCount++; continue; }
      }
      // The time in the key replaces a moved alarm without re-registering unchanged alarms.
      items.push({id: 'lq-study:' + JSON.stringify([userId, card.id, session.id, at.getTime(),...(companion?[companion]:[])]), at,...(companion?{companion}:{})});
    }
  }
  return { items, quietCount };
}

export function diffStudyReminders(existing: readonly string[], desired: ReturnType<typeof computeStudyReminderPlan>['items']) {
  const pending = new Set(existing.filter(id => id.startsWith('lq-study:')));
  const wanted = new Set(desired.map(item => item.id));
  return {
    cancel: [...pending].filter(id => !wanted.has(id)),
    schedule: desired.filter(item => !pending.has(item.id)),
  };
}
