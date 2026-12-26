import {isExplicitRestNow} from './chatRestIntent';
import {profileDayKey} from '../clock/profileDay';
import type { HomeTaskItem } from '../home/taskOrdering';
import { chooseFreeTimeActivity } from './freeTime';
import { nextLocalDayBoundary } from './agendaDayPreview';
import {activeStudyBlocks,type NamedStudyBlock} from './taskMove';
import type {ProjectCard} from './projects';
import {CHAT_DURATION_SOURCE,normalizeChatDuration} from './chatTimeWords';

const MINUTE = 60_000;
type Task = Pick<HomeTaskItem, 'id' | 'title' | 'status' | 'important' | 'duration_min' | 'scheduled_at'> & Partial<Pick<HomeTaskItem,'schedule_time'|'occurrence_date'>>;
export type CheckInStage = 'tentative' | 'leaving' | 'home';

export function parseCheckInMinutes(value: string, maximum: number): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const minutes = Number(value);
  return minutes <= maximum ? minutes : null;
}

export function planDayCheckIn<T extends Task>(tasks: readonly T[], input: {
  timeZone?: string; studyBlocks?: readonly NamedStudyBlock[];cards?:readonly ProjectCard[];
  checkedInAt: Date; now: Date; travel: number; rest: number; window: number; exclude?: ReadonlySet<string>;
}) {
  const {checkedInAt, now, travel, rest, window, exclude, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, studyBlocks = [],cards=[]} = input;
  const began = checkedInAt.getTime(), current = now.getTime();
  if (!Number.isFinite(began) || !Number.isFinite(current) || current < began ||
      ![travel, rest, window].every(n => Number.isInteger(n) && n >= 0 && n <= 240)) {
    return {kind:'invalid' as const};
  }
  let midnight: number;
  try {
    midnight = nextLocalDayBoundary(checkedInAt, timeZone);
  } catch (error) {
    if (error instanceof RangeError) return {kind:'invalid' as const};
    throw error;
  }
  if (current >= midnight) return {kind:'expired' as const};
  const arrival = new Date(began + travel * MINUTE);
  const workStarts = began + (travel + rest) * MINUTE;
  const startsAt = new Date(Math.max(current, workStarts));
  const latest = Math.min(workStarts + window * MINUTE, midnight);
  if (startsAt.getTime() >= latest) return {kind:'no_window' as const, arrival, startsAt};
  const today=profileDayKey(now,timeZone);
  const dayTasks=tasks.filter(task=>!task.occurrence_date||task.occurrence_date===today);
  const fixedTasks = dayTasks.filter(task => task.status === 'pending' && (task.scheduled_at || task.schedule_time));
  const unknownTime = fixedTasks.find(task => !task.scheduled_at || !Number.isFinite(Date.parse(task.scheduled_at)));
  if (unknownTime) return {kind:'unknown_time' as const, task:unknownTime, arrival};
  const scheduled = [
    ...fixedTasks.map(task => {
      const start = Date.parse(task.scheduled_at!);
      const duration = task.duration_min ?? 0;
      const end = Number.isFinite(duration) && duration > 0 ? start + duration * MINUTE : Infinity;
      return {task, start, end};
    }),
    ...[...activeStudyBlocks(cards,checkedInAt,timeZone),...studyBlocks].flatMap(task => {
      const start = Date.parse(task.starts_at), end = Date.parse(task.ends_at);
      return Number.isFinite(start) && Number.isFinite(end) && end > start ? [{task, start, end}] : [];
    }),
  ].sort((a,b) => a.start - b.start);
  const conflict = scheduled.find(({start,end}) =>
    // Mention a commitment during travel/rest even if work would start later.
    (start >= Math.max(began, current) && start <= startsAt.getTime()) ||
    (start < current && end > current)
  );
  if (conflict) return {kind:'commitment' as const, task:conflict.task, arrival, startsAt};
  const next = scheduled.find(({start}) => start > startsAt.getTime() && start < latest);
  const endsAt = new Date(next?.start ?? latest);
  const choice = chooseFreeTimeActivity(dayTasks.filter(task => !task.scheduled_at && !task.schedule_time),cards,startsAt,endsAt,{excludedIds:exclude,timeZone});
  return {kind:'proposal' as const, arrival, startsAt, endsAt, next:next?.task, choice};
}

export type CheckInValues = {travel:string;rest:string;window:string};
export type CheckInFollowUp = {kind:'values';values:Partial<CheckInValues>}
  | {kind:'preview'|'rest'|'cancel'|'clarify'};

/** Parse only labeled estimates. Never invent which number means travel or rest. */
export function parseCheckInFollowUp(text:string,stage:CheckInStage):CheckInFollowUp|null {
 if(stage==='tentative')return null;
 const s=text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ')
   // Keep a composite duration intact when the rest of the sentence is split
   // into labeled travel/rest/free clauses. Never collapse an invalid value.
   .replace(/\b(\d{1,4}\s*hours?)\s+and\s+(\d{1,3}\s*(?:minutes?|mins?))\b/g,'$1 $2');
 if(/^(see what fits|what fits|show (me )?(a|the) plan|suggest a task|what can i do)$/.test(s))return {kind:'preview'};
 if(isExplicitRestNow(s))return {kind:'rest'};
 if(/^(cancel( check-in)?|keep my plan|not now|leave it open)$/.test(s))return {kind:'cancel'};
 const duration='(?:'+CHAT_DURATION_SOURCE+'|\\d{1,3})';
 if(new RegExp('^'+duration+'$').test(s))return {kind:'clarify'};
 const pattern=(before:string,after:string)=>[new RegExp('^'+before+'('+duration+')$'),new RegExp('^('+duration+')'+after+'$')];
 const parseEstimate=(raw:string):number|null=>{
   if(/^\d{1,3}$/.test(raw))return parseCheckInMinutes(raw,240);
   if(/^0{1,4}\s*(?:minutes?|mins?|hours?)$/.test(raw))return 0;
   const minutes=normalizeChatDuration(raw);
   return minutes!==null&&minutes<=240?minutes:null;
 };
 const rules:[keyof CheckInValues,RegExp[]][]=[
  ['travel',pattern('(?:travel|trip|getting home|(?:it )?takes?)\\s*(?:for\\s+|:\\s*)?', '\\s+(?:travel|to (?:get|go) home|home|for travel)')],
  ['rest',pattern('(?:rest|break|(?:i )?(?:need|want) (?:to rest|a break))\\s*(?:for\\s+|:\\s*)?', '\\s+(?:rest|break|to rest|for rest)')],
  ['window',pattern('(?:free(?: time)?|work(?: window)?)\\s*(?:for\\s+|:\\s*)?', '\\s+(?:free(?: time)?(?: after rest)?|to spare|for work|work)')],
 ];
 // Each clause must be understood independently; no partial silent changes.
 const parts=s.split(/\s*[,;]\s*|\s+(?:and|then)\s+/).map(c=>c.replace(/^(?:then\s+|and\s+)/,'').trim());
 const values:Partial<CheckInValues>={};
 for(let part of parts){
   // Common natural wrappers; keep actual field labels.
   part=part.replace(/^(?:i(?:'ll| will) |i am going to |i(?:'d| would) like to )/,'')
     .replace(/^(?:it(?:'ll| will) take(?: me)? )/,'')
     .replace(new RegExp('^(?:i )?(?:have|will have|need|want|(?:it )?takes?) (?='+duration+'\\s+(?:free|to spare|rest|break|to rest|to (?:get|go) home))'), '');
   let matched=false;
   for(const [field,patterns] of rules){
     if(stage==='home'&&field==='travel')continue;
     for(const p of patterns){
       const found=p.exec(part);
       if(!found)continue;
       const minutes=parseEstimate(found[1]);
       if(values[field]!==undefined||minutes===null)return {kind:'clarify'};
       values[field]=String(minutes);matched=true;break;
     }
     if(matched)break;
   }
   if(!matched)return Object.keys(values).length>0||/\d/.test(s)&&/\b(?:minutes?|mins?|travel|rest|free|home|break)\b/.test(s)?{kind:'clarify'}:null;
 }
 return Object.keys(values).length?{kind:'values',values}:null;
}
