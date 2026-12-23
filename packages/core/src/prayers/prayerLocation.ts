import {uniqueWallTimeDate} from '../notifications/studyReminders';

export const PRAYER_METHODS=[
 {id:1,label:'Karachi (University of Islamic Sciences)'},
 {id:2,label:'ISNA'},
 {id:3,label:'Muslim World League'},
 {id:4,label:'Umm al-Qura'},
 {id:5,label:'Egyptian General Authority'},
] as const;
export const PRAYER_SCHOOLS=[{id:1,label:'Hanafi'},{id:0,label:'Standard (Shafi‘i, Maliki, Hanbali)'}] as const;
export const PRAYER_CITY_PRESETS=[
 {name:'Faisalabad',lat:31.45,lng:73.14},
 {name:'Lahore',lat:31.52,lng:74.36},
 {name:'Karachi',lat:24.86,lng:67.01},
 {name:'Islamabad',lat:33.68,lng:73.05},
] as const;
export const PRAYER_CLOCK_KEYS=['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha','NextFajr'] as const;
export type PrayerClockKey=typeof PRAYER_CLOCK_KEYS[number];
export type PrayerTimings=Record<PrayerClockKey,string>&{TimeZone:string};
export type PrayerLocationChoice={lat:number;lng:number;method:number;school:number};
export type PrayerLocationReview={choice:PrayerLocationChoice;day:string;timezone:string;expectedLocation:Record<string,unknown>|null;today:string;times:PrayerTimings};
const coordinate=(raw:string,limit:number):number|null=>{
 const text=raw.trim();
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return null;
 const n=Number(text);if(!Number.isFinite(n)||Math.abs(n)>limit)return null;
 return Math.sign(n)*Math.round((Math.abs(n)+Number.EPSILON)*100)/100||0;
};
export function prayerLocationChoice(lat:string,lng:string,method:number,school:number):PrayerLocationChoice|null{
 const a=coordinate(lat,90),b=coordinate(lng,180);
 if(a===null||b===null||!PRAYER_METHODS.some(m=>m.id===method)||!PRAYER_SCHOOLS.some(s=>s.id===school))return null;
 return {lat:a,lng:b,method,school};
}
export function prayerZonesMatch(a:string,b:string):boolean{
 try{return new Intl.DateTimeFormat('en',{timeZone:a}).resolvedOptions().timeZone===new Intl.DateTimeFormat('en',{timeZone:b}).resolvedOptions().timeZone;}catch{return false;}
}
export function checkedPrayerTimings(value:unknown,day:string,timezone:string):PrayerTimings|null{
 if(!value||typeof value!=='object')return null;
 const times=value as Record<string,unknown>;
 if(typeof times.TimeZone!=='string'||!prayerZonesMatch(times.TimeZone,timezone))return null;
 const d=new Date(day+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==day)return null;
 d.setUTCDate(d.getUTCDate()+1);
 const next=d.toISOString().slice(0,10);
 let prev=-Infinity;
 for(const key of PRAYER_CLOCK_KEYS){
   const wall=times[key];
   if(typeof wall!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(wall))return null;
   const instant=uniqueWallTimeDate(key==='NextFajr'?next:day,wall,timezone);
   if(!instant||instant.getTime()<=prev)return null;
   prev=instant.getTime();
 }
 return Object.fromEntries([...PRAYER_CLOCK_KEYS,'TimeZone'].map(k=>[k,times[k]])) as PrayerTimings;
}
