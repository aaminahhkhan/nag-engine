import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {checkedPrayerTimings,prayerLocationChoice,type PrayerLocationChoice} from '../prayers/prayerLocation';
import {PRAYER_ORDER,type PrayerName} from '../prayers/prayerSchedule';
import {laterAgendaOffset} from './laterAgenda';
import {validProjectDate} from './projects';

export type LaterPrayerLocation={enabled?:boolean;lat?:number;lng?:number;method?:number;school?:number;effective_date?:string;timezone_review_required?:boolean}|null;
export type LaterPrayerWindow={prayer:PrayerName;date:string;startsAt:string;endsAt:string;kind:'saved'|'calculated'};
export type LaterPrayerSaved={state:'saved'|'absent'|'incomplete';rows:LaterPrayerWindow[];prior:LaterPrayerWindow|null;priorUnverified:boolean};
const priorDate=(day:string)=>new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
const nextDate=(day:string)=>new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
export const priorPrayerDate=priorDate;
export function laterPrayerChoice(location:LaterPrayerLocation,day:string):PrayerLocationChoice|null{
 if(!location||location.enabled===false||location.timezone_review_required===true||!validProjectDate(day)
  ||typeof location.lat!=='number'||typeof location.lng!=='number'
  ||location.effective_date!==undefined&&(!validProjectDate(location.effective_date)||location.effective_date>day))return null;
 return prayerLocationChoice(String(location.lat),String(location.lng),location.method??1,location.school??1);
}
export const prayerLocationSignature=(location:LaterPrayerLocation)=>JSON.stringify(location===null?null:Object.entries(location).sort(([a],[b])=>a.localeCompare(b)));
const exactIso=(v:unknown):v is string=>typeof v==='string'&&/T/.test(v)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
function savedWindow(value:unknown,owner:string,date:string,zone:string):LaterPrayerWindow|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.user_id!==owner||r.occurrence_date!==date||typeof r.id!=='string'||!r.id||!PRAYER_ORDER.includes(r.prayer as PrayerName)
 ||!exactIso(r.window_start)||!exactIso(r.window_end)||!['pending','done','skipped'].includes(String(r.status)))return null;
 const start=Date.parse(r.window_start),end=Date.parse(r.window_end);
 if(end<=start||end-start>86400000||profileDayKey(new Date(start),zone)!==date)return null;
 const endDay=profileDayKey(new Date(end),zone);
 if(endDay!==date&&(r.prayer!=='isha'||endDay!==nextDate(date)))return null;
 return {prayer:r.prayer as PrayerName,date,startsAt:r.window_start,endsAt:r.window_end,kind:'saved'};
}
/** An actual canonical day is all five or an explicit incomplete result.
 * A separately verified prior Isha can be displayed without pretending that
 * an unknown selected day is empty. Never fill a partially saved day. */
export function laterSavedPrayerWindows(value:unknown,priorValue:unknown,owner:string,today:string,day:string,zone:string):LaterPrayerSaved|null{
 if(!owner||laterAgendaOffset(today,day)===null||!Array.isArray(value)||!Array.isArray(priorValue))return null;
 let prior:LaterPrayerWindow|null=null,priorUnverified=false;
 if(priorValue.length){
  const r=priorValue.length===1?savedWindow(priorValue[0],owner,priorDate(day),zone):null;
  if(!r||r.prayer!=='isha')priorUnverified=true;
  else if(profileDayKey(new Date(r.endsAt),zone)===day){
   const midnight=uniqueWallTimeDate(day,'00:00',zone);
   if(!midnight)priorUnverified=true;
   else if(Date.parse(r.endsAt)>midnight.getTime())prior=r;
  }
 }
 const absent=value.length===0;
 const rows=value.map(r=>savedWindow(r,owner,day,zone));
 const sorted=PRAYER_ORDER.map(p=>rows.find(r=>r?.prayer===p));
 const complete=rows.length===5&&sorted.every(Boolean)&&new Set(value.map(v=>v?.id)).size===5
   &&sorted.every((r,i)=>i===0||Date.parse(sorted[i-1]!.endsAt)<=Date.parse(r!.startsAt));
 return {state:absent?'absent':complete?'saved':'incomplete',rows:complete?sorted as LaterPrayerWindow[]:[],prior,priorUnverified};
}
const clocks=[['fajr','Fajr','Sunrise'],['dhuhr','Dhuhr','Asr'],['asr','Asr','Maghrib'],['maghrib','Maghrib','Isha'],['isha','Isha','NextFajr']] as const;
export function laterCalculatedPrayerWindows(value:unknown,choice:PrayerLocationChoice,day:string,zone:string):LaterPrayerWindow[]|null{
 if(!value||typeof value!=='object')return null;
 const data=value as Record<string,unknown>;
 if(data.date!==day||data.lat_rounded!==choice.lat||data.lng_rounded!==choice.lng||data.method!==choice.method||data.school!==choice.school)return null;
 const times=checkedPrayerTimings(data.times,day,zone);
 if(!times)return null;
 const rows=clocks.map(([prayer,start,end])=>{
  const a=uniqueWallTimeDate(day,times[start],zone),b=uniqueWallTimeDate(end==='NextFajr'?nextDate(day):day,times[end],zone);
  return a&&b&&b.getTime()>a.getTime()&&b.getTime()-a.getTime()<=86400000?{prayer,date:day,startsAt:a.toISOString(),endsAt:b.toISOString(),kind:'calculated' as const}:null;
 });
 return rows.every(Boolean)?rows as LaterPrayerWindow[]:null;
}
