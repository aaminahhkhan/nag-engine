import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {validProjectDate} from '../planner/projects';
import {parseSavedPrayerHistory,type SavedPrayerHistoryRow} from './prayerHistory';
import {PRAYER_ORDER,type PrayerName} from './prayerSchedule';

export type PrayerTodayIntent={kind:'today'|'next'|'current'}|{kind:'named';prayer:PrayerName;date:'today'|'current'};
const aliases:Record<string,PrayerName>={fajr:'fajr',fajer:'fajr',dhuhr:'dhuhr',zuhr:'dhuhr',zuhar:'dhuhr',zohar:'dhuhr',asr:'asr',asar:'asr',maghrib:'maghrib',magrib:'maghrib',isha:'isha',esha:'isha',ishaa:'isha',eshaa:'isha'};
/** Explicit read-only questions. Never interpret a mark, reminder, future date
 * or religious/legal question as a timing lookup. */
export function prayerTodayIntent(text:string):PrayerTodayIntent|null{
 const q=text.trim().toLowerCase().replace(/[’]/g,"'").replace(/[?!.]+$/,'').replace(/\s+/g,' ').replace(/ or not$/,'');
 if(/^(?:(?:show|check|view|open|tell me|what are) (?:me )?(?:my |the )?(?:today's prayer times|prayer times(?: today)?|today's prayers)|(?:my )?prayer times(?: today)?)$/.test(q))return {kind:'today'};
 if(/^(?:what(?:'s| is) (?:my |the )?next prayer|when is (?:my |the )?next prayer|which prayer is next|next prayer(?: time)?)$/.test(q))return {kind:'next'};
 if(/^(?:is it (?:time for |time to pray )?(?:a )?prayer(?: time)?|which prayer (?:is due|is it time for)(?: now)?|(?:what|which) prayer is it time for|is it namaz time)$/.test(q))return {kind:'current'};
 const patterns=[
  /^(?:is it (?:already )?time (?:for|to pray)|is it|what time is|what's the time for|when is|when does|what time does|has|is) (\w+)(?: (?:prayer|namaz|salah))?(?: (?:time|due|now|today|yet|started|start|end|over))?(?: today)?$/,
  /^(?:has|did) (\w+) (?:prayer )?(?:time )?(?:start|started|end|ended)(?: yet| today)?$/,
  /^(\w+) (?:prayer )?time(?: today)?$/,
 ];
 for(const pattern of patterns){const m=q.match(pattern);if(m&&Object.hasOwn(aliases,m[1])){const current=!/\btoday\b/.test(q)&&(/^(?:is |has |did )/.test(q)||/\bend(?:ed)?(?: yet)?$/.test(q));return {kind:'named',prayer:aliases[m[1]],date:current?'current':'today'};}}
 return null;
}
export type PrayerTodayRows={owner:string;today:string;zone:string;rows:SavedPrayerHistoryRow[];carry:SavedPrayerHistoryRow|null;dayComplete:boolean;priorKnown:boolean};
export function parsePrayerTodayRows(value:unknown,owner:string,today:string,zone:string):PrayerTodayRows|null{
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||!Array.isArray(value)||value.length>10)return null;
 const prior=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 if(!validProjectDate(prior))return null;
 const parsed=parseSavedPrayerHistory(value,owner,today,zone,7);
 if(!parsed||parsed.days.some(d=>d.rows.length&&d.day!==today&&d.day!==prior))return null;
 const daily=parsed.days.find(d=>d.day===today)?.rows??[],old=parsed.days.find(d=>d.day===prior)?.rows??[];
 const rowValid=(r:SavedPrayerHistoryRow)=>{
  const a=Date.parse(r.start),b=Date.parse(r.end);
  return profileDayKey(r.start,zone)===r.day&&b>a&&b-a<=86400000&&
   (r.prayer==='isha'?[r.day,new Date(Date.parse(r.day+'T00:00:00Z')+86400000).toISOString().slice(0,10)].includes(profileDayKey(r.end,zone)??''):profileDayKey(r.end,zone)===r.day);
 };
 if(!daily.every(rowValid))return null;
 if(daily.some((row,i)=>i>0&&Date.parse(daily[i-1].end)>Date.parse(row.start)))return null;
 const previousIsha=old.find(r=>r.prayer==='isha'&&rowValid(r))??null;
 const carry=previousIsha&&profileDayKey(previousIsha.end,zone)===today?previousIsha:null;
 if(carry&&daily.length&&Date.parse(carry.end)>Date.parse(daily[0].start))return null;
 const dayComplete=daily.length===5&&daily.every((r,i)=>r.prayer===PRAYER_ORDER[i]);
 return {owner,today,zone,rows:dayComplete?daily:[],carry,dayComplete,priorKnown:!!previousIsha};
}
export type PrayerWindowTiming='upcoming'|'active'|'ended';
/** Interval timing is independent of the saved mark. A recorded checkmark
 * never changes when the saved window opens/closes. At shared endpoints the
 * later opening takes precedence. */
export function prayerWindowTiming(row:SavedPrayerHistoryRow,now:Date):PrayerWindowTiming{
 const ms=now.getTime();return ms<Date.parse(row.start)?'upcoming':ms<Date.parse(row.end)?'active':'ended';
}
export function prayerTodayView(source:PrayerTodayRows,intent:PrayerTodayIntent,now:Date){
 if(profileDayKey(now,source.zone)!==source.today)return null;
 const rows=[...(source.carry?[source.carry]:[]),...source.rows];
 const active=rows.find(r=>prayerWindowTiming(r,now)==='active')??null;
 const next=source.rows.find(r=>prayerWindowTiming(r,now)==='upcoming')??null;
 // A current-time Isha question after midnight refers to the still-open
 // original previous-date window; an explicit today/start lookup stays today.
 const named=intent.kind==='named'?(intent.date==='current'&&intent.prayer==='isha'&&source.carry&&prayerWindowTiming(source.carry,now)==='active'?source.carry:source.rows.find(r=>r.prayer===intent.prayer)??null):null;
 const focus=intent.kind==='named'?named:intent.kind==='next'?next:active??next;
 const boundaries=rows.flatMap(r=>[Date.parse(r.start),Date.parse(r.end)]).filter(n=>n>now.getTime());
 return {active,next,named,focus,validUntil:Math.min(now.getTime()+120000,...boundaries)};
}
