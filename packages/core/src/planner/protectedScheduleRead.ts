import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,type UniqueWallTimeResolver} from '../notifications/studyReminders';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';
import {protectedClockForDate,protectedDateCancelled,protectedOccurrence,protectedScheduleIncludesDate,rescheduledProtectedDates,validProtectedTime,type ProtectedTime} from './protectedTime';

const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const norm=(title:string)=>title.trim().normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
const named=(title:string)=>title.trim().length>0&&title.length<=80&&!/[\r\n;|\u0000]/.test(title);
export type ProtectedScheduleRequest={title:string};
export function protectedScheduleIntent(message:string):ProtectedScheduleRequest|'clarify'|null{
 const text=message.trim().replace(/[.!?]+$/,'');
 const explicit=/^(?:(?:show|review|check|open) (?:my )?(?:saved )?(?:protected schedule|protected calendar|protected dates)|when is my next protected window)\b(.*)$/i.exec(text);
 if(explicit){const m=/^\s*:\s*(.+)$/.exec(explicit[1]);return m&&named(m[1])?{title:m[1].trim()}:'clarify';}
 const natural=/^when (?:is|does) (?:my )?(?:next )?(tuition|university|class|work|appointment|rest|meal|travel)(?: next| start)?$/i.exec(text);
 return natural?{title:natural[1]}:null;
}
export const PROTECTED_READ_DAYS=14;
export type ProtectedReadState='upcoming'|'active'|'ended'|'cancelled'|'unresolved';
export type ProtectedScheduleReadRow={sourceId:string;series:number;title:string;kind:ProtectedTime['kind'];date:string;sourceDate:string;sourceZone:string;clock:string;minutes:number;startsAt:string|null;endsAt:string|null;state:ProtectedReadState;moved:boolean;earlyEnd:boolean;continues:boolean;endsLater:boolean};
export type ProtectedScheduleRead={title:string;today:string;through:string;zone:string;matched:number;rows:ProtectedScheduleReadRow[]};
/** Named, device-only calendar snapshot. Exact matches are all shown; no
 * attendance, availability or missed-work inference. A cancelled date keeps
 * its original series identity, but never receives a live occurrence. */
export function readProtectedSchedule(entries:readonly ProtectedTime[],request:ProtectedScheduleRequest,today:string,zone:string,now:number,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):ProtectedScheduleRead|null{
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||!Number.isFinite(now)||profileDayKey(new Date(now),zone)!==today||!named(request.title)||!Array.isArray(entries)||entries.length>500||!entries.every(validProtectedTime)||new Set(entries.map(r=>r.id)).size!==entries.length)return null;
 const matches=entries.filter(r=>norm(r.title)===norm(request.title)).sort((a,b)=>a.id.localeCompare(b.id));
 const through=shift(today,PROTECTED_READ_DAYS-1),rows:ProtectedScheduleReadRow[]=[];
 // Avoid re-solving the same wall clock for duplicated series.
 const cache=new Map<string,Date|null>();
 const cached:UniqueWallTimeResolver=(day,clock,zone)=>{const key=JSON.stringify([day,clock,zone]);if(!cache.has(key))cache.set(key,resolve(day,clock,zone));return cache.get(key)!;};
 for(const [index,entry] of matches.entries()){
  const sourceZone=entry.examZone??entry.prayerWindow?.zone??zone;
  const pinned=sourceZone!==zone||entry.kind==='exam'||entry.kind==='prayer';
  const dates=entry.days?Array.from({length:PROTECTED_READ_DAYS+2},(_,i)=>shift(today,i-2)):[entry.day];
  for(const sourceDate of dates){
   if(!protectedScheduleIncludesDate(entry,sourceDate))continue;
   const cancelled=protectedDateCancelled(entry,sourceDate),clock=protectedClockForDate(entry,sourceDate);
   const occurrence=cancelled?null:protectedOccurrence(entry,zone,sourceDate,cached);
   const start=occurrence?.startsAt??null,end=occurrence?.endsAt??null;
   const startDay=start?profileDayKey(new Date(start),zone):sourceDate,endDay=end?profileDayKey(new Date(Date.parse(end)-1),zone):sourceDate;
   if(!startDay||!endDay) return null;
   // An unresolved pinned date may land on adjacent profile dates; an
   // unresolved prior-day wall clock may continue into today. Show the
   // saved date as unverified; never fabricate a profile instant.
   const uncertain=!start&&!cancelled;
   if(uncertain?(sourceDate<shift(today,-2)||sourceDate>shift(through,pinned?2:0)):(startDay>through||endDay<today))continue;
   const date=startDay<today&&!uncertain?today:startDay;
   const state:ProtectedReadState=cancelled?'cancelled':!start||!end?'unresolved':Date.parse(end)<=now?'ended':Date.parse(start)<=now?'active':'upcoming';
   rows.push({sourceId:entry.id,series:index+1,title:entry.title,kind:entry.kind,date,sourceDate,sourceZone,clock,minutes:entry.minutes,startsAt:start,endsAt:end,state,
    moved:rescheduledProtectedDates(entry).some(r=>r.date===sourceDate),earlyEnd:!!occurrence?.earlyEnd,continues:!!start&&startDay<today,endsLater:!!end&&profileDayKey(new Date(end),zone)!==startDay});
  }
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)|| (a.startsAt??'9999').localeCompare(b.startsAt??'9999')||a.clock.localeCompare(b.clock)||a.series-b.series||a.sourceDate.localeCompare(b.sourceDate));
 return {title:request.title,today,through,zone,matched:matches.length,rows};
}
