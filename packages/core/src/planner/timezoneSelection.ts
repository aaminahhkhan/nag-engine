import {exactTimezoneNames,timezoneRows} from './timezoneData';

const exactNames=new Set(exactTimezoneNames);
const aliases:Readonly<Record<string,readonly string[]>>={
 'Asia/Karachi':['Faisalabad','Lahore','Islamabad','Rawalpindi','Multan','Peshawar','Quetta','Sialkot','Gujranwala','Hyderabad Pakistan','PKT'],
 'Asia/Kolkata':['New Delhi','Delhi','Mumbai','Bangalore','Bengaluru','Chennai','Hyderabad India','Calcutta'],
 'Europe/London':['United Kingdom','UK','England','Scotland','Wales','Northern Ireland','Britain'],
 'America/New_York':['New York City','NYC','Washington DC','Eastern US'],
 'America/Los_Angeles':['Los Angeles','San Francisco','California','Pacific US'],
 'Asia/Dubai':['UAE','United Arab Emirates','Abu Dhabi','Sharjah'],
 'Asia/Riyadh':['Saudi Arabia','Makkah','Mecca','Medina','Jeddah'],
 'Asia/Dhaka':['Bangladesh','Dacca'],
 'UTC':['Coordinated Universal Time','Universal Time','GMT'],
};
const countryAliases:Readonly<Record<string,readonly string[]>>={
 'United States':['USA','US','United States of America'],
 'United Kingdom':['UK','Britain'],
 'United Arab Emirates':['UAE'],
 'Korea (South)':['South Korea'],
 'Korea (North)':['North Korea'],
};
const normalize=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_/.-]+/g,' ').replace(/\s+/g,' ').trim();
const cityFor=(zone:string)=>zone==='UTC'?'Coordinated Universal Time':zone.split('/').at(-1)!.replace(/_/g,' ');

/** General runtime support for existing profile data, including accepted aliases. */
export function validLifeQuestTimezone(value:string):boolean {
 if(!value||value.length>100)return false;
 try{new Intl.DateTimeFormat('en',{timeZone:value}).format(new Date(0));return true;}catch{return false;}
}
/** New profile selections must use the exact spelling that the server can
 * review. Intl alone is case-insensitive (and may accept numeric offsets).
 * Keep exact known aliases; allow an exact runtime-canonical newer zone as
 * well. The existing database timezone guard remains authoritative. */
export function validProfileTimezoneSelection(raw:string):boolean{
 const value=raw.trim();
 if(!/^[A-Za-z][A-Za-z0-9_+.-]*(?:\/[A-Za-z0-9_+.-]+)*$/.test(value)||!validLifeQuestTimezone(value))return false;
 if(exactNames.has(value))return true;
 try{return new Intl.DateTimeFormat('en',{timeZone:value}).resolvedOptions().timeZone===value;}catch{return false;}
}
export type TimezoneChoice={zone:string;city:string;country:string};
export type TimezoneSearch={choices:TimezoneChoice[];total:number};
const catalog=timezoneRows.map(([zone,country])=>{
 const city=cityFor(zone),extra=[...(aliases[zone]??[]),...(countryAliases[country]??[])];
 return {zone,city,country,cityKey:normalize(city),countryKey:normalize(country),zoneKey:normalize(zone),extra:extra.map(normalize),haystack:normalize([zone,city,country,...extra].join(' '))};
});
const runtimeCache=new Map<string,boolean>();
function supported(zone:string){const cached=runtimeCache.get(zone);if(cached!==undefined)return cached;const valid=validProfileTimezoneSelection(zone);runtimeCache.set(zone,valid);return valid;}
/** Search cities, countries and exact-case identifier variants locally. Never
 * select the first match: the caller requires an explicit choice. */
export function searchTimezoneCities(raw:string,limit=6):TimezoneSearch{
 const needle=normalize(raw);if(needle.length<2||needle.length>100)return {choices:[],total:0};
 const tokens=needle.split(' '),matches:{zone:string;city:string;country:string;rank:number}[]=[];
 for(const entry of catalog){
  if(!tokens.every(token=>entry.haystack.includes(token))||!supported(entry.zone))continue;
  const rank=needle===entry.zoneKey?0:needle===entry.cityKey?1:entry.extra.includes(needle)?2:needle===entry.countryKey?3:entry.cityKey.startsWith(needle)?4:5;
  matches.push({zone:entry.zone,city:entry.city,country:entry.country,rank});
 }
 // Exact-case correction of an IANA alias or fixed named Etc zone not in
 // zone.tab. No guessed city/offset; retain the actual supported identifier.
 const direct=exactTimezoneNames.find(zone=>zone.toLowerCase()===raw.trim().toLowerCase());
 if(direct&&!matches.some(row=>row.zone===direct)&&supported(direct))matches.push({zone:direct,city:cityFor(direct),country:'',rank:0});
 matches.sort((a,b)=>a.rank-b.rank||a.city.localeCompare(b.city,'en')||a.zone.localeCompare(b.zone,'en'));
 const bounded=Math.max(1,Math.min(10,Math.floor(Number.isFinite(limit)?limit:6)));
 return {choices:matches.slice(0,bounded).map(({zone,city,country})=>({zone,city,country})),total:matches.length};
}
