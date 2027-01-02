import {validProjectDate} from '../planner/projects';
import {progressHistoryDays,progressWindows,type ProgressWindow} from '../planner/progressHistory';
import {PRAYER_ORDER,type PrayerName} from './prayerSchedule';

export type PrayerHistoryState='marked_within'|'marked_after'|'marked_unknown'|'unmarked'|'skipped';
export type SavedPrayerHistoryRow={id:string;day:string;prayer:PrayerName;start:string;end:string;markedAt:string|null;state:PrayerHistoryState};
export type SavedPrayerHistoryDay={day:string;rows:SavedPrayerHistoryRow[]};
export type SavedPrayerHistory={owner:string;anchor:string;zone:string;window:ProgressWindow;days:SavedPrayerHistoryDay[]};

const instant=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));

/** Interpret only persisted facts. Legacy marked rows may lack trustworthy
 * timing evidence; never infer an on-time/late outcome or a missed prayer. */
export function parseSavedPrayerHistory(value:unknown,owner:string,anchor:string,zone:string,window:ProgressWindow):SavedPrayerHistory|null{
 const dates=progressHistoryDays(anchor,window);
 if(!owner||!zone||!dates.length||!Array.isArray(value)||value.length>dates.length*PRAYER_ORDER.length)return null;
 const days=dates.map(day=>({day,rows:[]} as SavedPrayerHistoryDay)),map=new Map(days.map(day=>[day.day,day]));
 const seenIds=new Set<string>(),seenSlots=new Set<string>();
 for(const input of value){
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const row=input as Record<string,unknown>;
  if(row.user_id!==owner||typeof row.id!=='string'||!row.id.trim()||seenIds.has(row.id)||typeof row.occurrence_date!=='string'||!validProjectDate(row.occurrence_date)||typeof row.prayer!=='string'||!PRAYER_ORDER.includes(row.prayer as PrayerName)||!instant(row.window_start)||!instant(row.window_end)||Date.parse(row.window_end)<=Date.parse(row.window_start)||typeof row.status!=='string'||!['pending','done','skipped'].includes(row.status)||(row.marked_at!==null&&!instant(row.marked_at))||(row.within_window!==null&&typeof row.within_window!=='boolean'))return null;
  const day=map.get(row.occurrence_date),key=row.occurrence_date+'|'+row.prayer;
  if(!day||seenSlots.has(key))return null;
  seenSlots.add(key);seenIds.add(row.id);
  let state:PrayerHistoryState;
  if(row.status==='done'){
   const at=typeof row.marked_at==='string'?Date.parse(row.marked_at):NaN;
   state=row.within_window===true&&at>=Date.parse(row.window_start)&&at<=Date.parse(row.window_end)?'marked_within':row.within_window===false&&at>Date.parse(row.window_end)?'marked_after':'marked_unknown';
  }else{
   // A pending/skipped record with a persisted mark is ambiguous, not proof
   // of an undone or completed prayer. Refuse the malformed history snapshot.
   if(row.marked_at!==null||row.within_window!==null)return null;
   state=row.status==='skipped'?'skipped':'unmarked';
  }
  day.rows.push({id:row.id,day:day.day,prayer:row.prayer as PrayerName,start:row.window_start,end:row.window_end,markedAt:row.marked_at as string|null,state});
 }
 for(const day of days)day.rows.sort((a,b)=>PRAYER_ORDER.indexOf(a.prayer)-PRAYER_ORDER.indexOf(b.prayer));
 return {owner,anchor,zone,window,days};
}
export function summarizePrayerHistory(days:readonly SavedPrayerHistoryDay[]){
 const result={recorded:0,marked:0,within:0,after:0,unknownTiming:0,unmarked:0,skipped:0,recordedDays:0,partialDays:0};
 for(const day of days){
  if(day.rows.length){result.recordedDays++;if(day.rows.length<PRAYER_ORDER.length)result.partialDays++;}
  for(const row of day.rows){
   result.recorded++;
   if(row.state.startsWith('marked_'))result.marked++;
   if(row.state==='marked_within')result.within++;
   else if(row.state==='marked_after')result.after++;
   else if(row.state==='marked_unknown')result.unknownTiming++;
   else if(row.state==='unmarked')result.unmarked++;
   else result.skipped++;
  }
 }
 return result;
}
// Each request is at most 30 saved dates. The earliest end date keeps all
// supported windows in the positive four-digit Gregorian years accepted by SQL.
const EARLIEST_PRAYER_ANCHOR='0001-01-30';
export function validPrayerHistoryAnchor(anchor:string,today:string):boolean{
 return validProjectDate(anchor)&&validProjectDate(today)&&anchor>=EARLIEST_PRAYER_ANCHOR&&anchor<=today;
}
export function adjacentPrayerHistoryAnchor(anchor:string,today:string,window:ProgressWindow,direction:-1|1):string|null{
 if(!validPrayerHistoryAnchor(anchor,today)||!progressWindows.includes(window)||(direction!==-1&&direction!==1))return null;
 const next=Date.parse(anchor+'T00:00:00Z')+direction*window*86400000;
 const clamped=new Date(Math.max(Date.parse(EARLIEST_PRAYER_ANCHOR+'T00:00:00Z'),Math.min(Date.parse(today+'T00:00:00Z'),next))).toISOString().slice(0,10);
 return clamped===anchor?null:clamped;
}
export type PrayerHistoryIntent={kind:'open';window:ProgressWindow;anchor?:string}|{kind:'clarify'};
/** Narrow, explicit read intent. Never construe a quoted task, religious
 * question, personal report, or request to mark as a history action. */
export function prayerHistoryIntent(message:string):PrayerHistoryIntent|null{
 const normalized=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const match=/^(?:open|show|view|review) (?:my |the )?(?:saved )?prayer (?:history|records)(?: (?:for )?(.*))?$/.exec(normalized);
 if(!match)return null;
 if(!match[1])return {kind:'open',window:7};
 const exact=/^(?:on |ending )?(\d{4}-\d{2}-\d{2})$/.exec(match[1]);
 if(exact)return validProjectDate(exact[1])&&exact[1]>=EARLIEST_PRAYER_ANCHOR?{kind:'open',window:7,anchor:exact[1]}:{kind:'clarify'};
 if(!/^(?:the )?(?:last|past) /.test(match[1]))return null;
 const period=/^(?:the )?(?:last|past) (7|14|30|seven|fourteen|thirty) days$/.exec(match[1]);
 if(!period)return {kind:'clarify'};
 const words:Record<string,ProgressWindow>={seven:7,fourteen:14,thirty:30};
 const window=words[period[1]]??Number(period[1]) as ProgressWindow;
 return progressWindows.includes(window)?{kind:'open',window}:{kind:'clarify'};
}
