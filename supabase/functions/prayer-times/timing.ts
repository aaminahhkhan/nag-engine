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

/** New explicit future preview route. A saved enabled location, exact owner
 * calendar and the same reviewed configuration are mandatory. Legacy today's
 * timetable / location review requests retain their existing contract. */
export function futurePreviewAllowed(body:Record<string,unknown>,owner:string,timezone:string,location:unknown,now=new Date()):boolean{
 if(body.future_preview!==true||body.expected_owner!==owner||body.expected_zone!==timezone||
    typeof body.date!=='string'||!validDate(body.date)||!location||typeof location!=='object'||Array.isArray(location))return false;
 const loc=location as Record<string,unknown>,expected=body.expected_location;
 if(loc.enabled===false||loc.timezone_review_required===true||!expected||typeof expected!=='object'||Array.isArray(expected))return false;
 const signature=(o:Record<string,unknown>)=>JSON.stringify(Object.entries(o).sort(([a],[b])=>a.localeCompare(b)));
 if(signature(loc)!==signature(expected as Record<string,unknown>)||['lat','lng','method','school'].some(k=>Object.hasOwn(body,k)))return false;
 let today:string;
 try{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get=(k:string)=>parts.find(p=>p.type===k)?.value??'';
  today=get('year')+'-'+get('month')+'-'+get('day');
 }catch{return false;}
 if(body.expected_today!==today||!validDate(today))return false;
 const offset=(Date.parse(body.date+'T00:00Z')-Date.parse(today+'T00:00Z'))/86400000;
 // The phone review is a distinct, explicit one-day request, never a wider
 // or automatic provider forecast. The existing Later preview is unchanged.
 const phone=Object.hasOwn(body,'phone_preview');
 return Number.isInteger(offset)&&(phone?body.phone_preview===true&&offset===1:offset>=7&&offset<=365)&&
    (loc.effective_date===undefined||typeof loc.effective_date==='string'&&validDate(loc.effective_date)&&loc.effective_date<=body.date);
}
