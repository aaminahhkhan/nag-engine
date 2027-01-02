/** Calendar identity in the user's profile zone, not the device or UTC day.
 * Cache formatters: rule evaluation repeatedly groups many events by day. */
const formatters=new Map<string,Intl.DateTimeFormat>();
export function profileDayKey(value:Date|string,zone='UTC'):string|null{
  const date=typeof value==='string'?new Date(value):value;
  if(!Number.isFinite(date.getTime()))return null;
  if(zone==='UTC')return date.toISOString().slice(0,10);
  try{
    let formatter=formatters.get(zone);
    if(!formatter){
      formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
      if(formatters.size>=32)formatters.delete(formatters.keys().next().value!);
      formatters.set(zone,formatter);
    }
    const parts=formatter.formatToParts(date);
    const year=parts.find(p=>p.type==='year')?.value,month=parts.find(p=>p.type==='month')?.value,day=parts.find(p=>p.type==='day')?.value;
    if(year&&month&&day)return year+'-'+month+'-'+day;
  }catch{}
  // Existing invalid or missing zones retain the original UTC fallback.
  return date.toISOString().slice(0,10);
}
export function profileDayOrdinal(value:Date|string,zone='UTC'):number|null{
  const day=profileDayKey(value,zone);
  return day===null?null:Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
}
