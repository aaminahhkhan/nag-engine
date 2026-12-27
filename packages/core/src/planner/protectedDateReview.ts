import {validProjectDate} from './projects';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {validProtectedTime,protectedDateCancelled,applyReviewedProtectedTime,type ProtectedTime,type ProtectedDateCancellation} from './protectedTime';

export type ProtectedDateRequest={title:string;date:string;action:'cancel'|'restore';rowId?:string};
export type ProtectedDateChoice={source:ProtectedTime;date:string;start:string;end:string};
export type ProtectedDateSeed={owner:string;day:string;zone:string;rows:ProtectedTime[];request:ProtectedDateRequest};
const norm=(v:string)=>v.trim().replace(/\s+/g,' ').toLowerCase();
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const named=(v:string)=>!!v&&v.length<=80&&!/[\r\n;|\u0000]/.test(v);
export function parseProtectedDateRequest(text:string,today:string):ProtectedDateRequest|'clarify'|null{
 const natural=/^(?:my )?(class|university|tuition|work) is (cancelled|canceled|back|restored) (today|tomorrow|\d{4}-\d{2}-\d{2})[.!?]?$/i.exec(text.trim());
 if(natural){const action=/cancel/i.test(natural[2])?'cancel':'restore';return parseProtectedDateRequest(action+' protected window: '+natural[1]+' | '+natural[3],today);}
 const m=/^(cancel|restore) (?:one )?(?:protected window|protected time|class date|tuition date)\b(.*)$/i.exec(text.trim());
 if(!m)return null;
 if(!validProjectDate(today)||!/^\s*:\s*/.test(m[2]))return 'clarify';
 const parts=m[2].replace(/^\s*:\s*/,'').replace(/[.!?]$/,'').split('|').map(s=>s.trim());
 if(parts.length!==2||!named(parts[0]))return 'clarify';
 const d=parts[1].toLowerCase(),date=d==='today'?today:d==='tomorrow'?shift(today,1):d;
 if(!validProjectDate(date)||date<today||date>shift(today,365))return 'clarify';
 return {title:parts[0],date,action:m[1].toLowerCase()==='cancel'?'cancel':'restore'};
}
export function protectedDateChoices(rows:readonly ProtectedTime[],request:ProtectedDateRequest,today:string,zone:string,now:number):ProtectedDateChoice[]{
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||profileDayKey(new Date(now),zone)!==today||!validProjectDate(request.date)||request.date<today||request.date>shift(today,365)||!named(request.title)||!['cancel','restore'].includes(request.action))return [];
 const day=new Date(request.date+'T00:00:00Z').getUTCDay()||7;
 const counts=new Map<string,number>();for(const row of rows)counts.set(row.id,(counts.get(row.id)??0)+1);
 return rows.flatMap(row=>{
  if(counts.get(row.id)!==1||!validProtectedTime(row)||!row.days?.includes(day)||row.day>request.date||(row.kind!=='class'&&row.kind!=='work')||
    norm(row.title)!==norm(request.title)||request.rowId&&row.id!==request.rowId||row.earlyEnds?.some(e=>e.date===request.date))return [];
  const cancelled=protectedDateCancelled(row,request.date);
  if(cancelled!==(request.action==='restore')||!cancelled&&(row.cancelledDates?.length??0)>=366&&!row.cancelledDates?.some(c=>c.date===request.date))return [];
  const start=uniqueWallTimeDate(request.date,row.time,zone);
  if(!start||start.getTime()<=now)return [];
  return [{source:row,date:request.date,start:start.toISOString(),end:new Date(start.getTime()+row.minutes*60000).toISOString()}];
 }).sort((a,b)=>a.start.localeCompare(b.start)||a.source.id.localeCompare(b.source.id));
}
export function applyProtectedDateReview(rows:ProtectedTime[],seed:ProtectedDateSeed,choice:ProtectedDateChoice,owner:string,day:string,zone:string,now:number):ProtectedTime[]|null{
 if(seed.owner!==owner||seed.day!==day||seed.zone!==zone||seed.rows!==rows)return null;
 const exact=protectedDateChoices(rows,seed.request,day,zone,now).find(c=>JSON.stringify(c)===JSON.stringify(choice));
 if(!exact||exact.source.kind!=='class'&&exact.source.kind!=='work'||!exact.source.days)return null;
 const {cancelledDates,...regular}=exact.source;
 const next=(cancelledDates??[]).filter(c=>c.date!==exact.date);
 if(seed.request.action==='cancel'){
  const cancellation:ProtectedDateCancellation={date:exact.date,kind:exact.source.kind,fromDay:exact.source.day,clock:exact.source.time,minutes:exact.source.minutes,days:[...exact.source.days]};
  next.push(cancellation);
 }
 return applyReviewedProtectedTime(rows,exact.source,next.length?{...regular,cancelledDates:next}:regular);
}
