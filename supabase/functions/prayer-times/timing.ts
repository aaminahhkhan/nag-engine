export const TIMING_KEYS=['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha','NextFajr'] as const;
export type Timings=Record<typeof TIMING_KEYS[number],string>&{TimeZone:string};
export const validDate=(value:string)=>{
 const d=new Date(value+'T00:00:00Z');
 return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
};
export const addDay=(value:string)=>{
 const d=new Date(value+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);
};
export const aladhanDate=(value:string)=>value.split('-').reverse().join('-');
// SQL also checks the name, with explicit UTC alias equivalence. Do not infer
// the zone from an offset: different regions can share that offset today.
export const zonesMatch=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'&&
 (a===b||(['UTC','Etc/UTC'].includes(a)&&['UTC','Etc/UTC'].includes(b)));
export function cleanTime(raw:unknown):string|null{
 if(typeof raw!=='string')return null;
 const match=raw.trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?:\s*\([^)]*\))?$/);
 return match?match[1]+':'+match[2]:null;
}
export function verifiedCache(raw:unknown,zone:string):Timings|null{
 if(!raw||typeof raw!=='object')return null;
 const times=raw as Record<string,unknown>;
 if(times.Source==='dev-fixture'||!zonesMatch(times.TimeZone,zone))return null;
 const result:Record<string,string>={TimeZone:String(times.TimeZone)};
 let previous='';
 for(const key of TIMING_KEYS){
   const time=cleanTime(times[key]);
   if(!time||time!==times[key]||(key!=='NextFajr'&&time<=previous))return null;
   result[key]=time;previous=time;
 }
 return result as Timings;
}
export function verifiedProviderTimes(today:any,tomorrow:any,date:string,timezone:string):Timings|null{
 if(today?.date?.gregorian?.date!==aladhanDate(date)||tomorrow?.date?.gregorian?.date!==aladhanDate(addDay(date)))return null;
 const zone=today?.meta?.timezone;
 if(!zonesMatch(zone,timezone)||!zonesMatch(tomorrow?.meta?.timezone,zone))return null;
 const times:Record<string,unknown>={TimeZone:zone,NextFajr:cleanTime(tomorrow?.timings?.Fajr)};
 for(const key of TIMING_KEYS.filter(k=>k!=='NextFajr'))times[key]=cleanTime(today?.timings?.[key]);
 return verifiedCache(times,timezone);
}
