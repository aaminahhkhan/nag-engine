import {validProjectDate} from './projects';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {isDateAdjustableProtectedKind,validProtectedTime,protectedDateCancelled,protectedClockForDate,rescheduledProtectedDates,applyReviewedProtectedTime,type ProtectedTime,type ProtectedDateCancellation,type ProtectedDateReschedule} from './protectedTime';

export type ProtectedDateAction='cancel'|'restore'|'move'|'restore-time';
export type ProtectedDateRequest={title:string;date:string;action:ProtectedDateAction;rowId?:string;clock?:string};
export type ProtectedDateChoice={source:ProtectedTime;date:string;start:string;end:string;newClock?:string;newStart?:string;newEnd?:string};
export type ProtectedDateSeed={owner:string;day:string;zone:string;rows:ProtectedTime[];request:ProtectedDateRequest};
const norm=(v:string)=>v.trim().replace(/\s+/g,' ').toLowerCase();
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const named=(v:string)=>!!v&&v.length<=80&&!/[\r\n;|\u0000]/.test(v);
export function parseProtectedDateRequest(text:string,today:string):ProtectedDateRequest|'clarify'|null{
 const natural=/^(?:my )?(class|university|tuition|work) is (cancelled|canceled|back|restored) (today|tomorrow|\d{4}-\d{2}-\d{2})[.!?]?$/i.exec(text.trim());
 if(natural){const action=/cancel/i.test(natural[2])?'cancel':'restore';return parseProtectedDateRequest(action+' protected window: '+natural[1]+' | '+natural[3],today);}
 const moved=/^(?:my )?(class|university|tuition|work) (?:starts|will start) at (\d{2}:\d{2}) (today|tomorrow|\d{4}-\d{2}-\d{2})[.!?]?$/i.exec(text.trim());
 if(moved)return parseProtectedDateRequest('Move protected window: '+moved[1]+' | '+moved[3]+' | '+moved[2],today);
 const reset=/^restore (?:the )?regular (?:protected )?time\b(.*)$/i.exec(text.trim());
 const m=/^(cancel|restore|move|reschedule) (?:one )?(?:protected window|protected time|class date|tuition date)\b(.*)$/i.exec(text.trim());
 if(!m&&!reset)return null;
 const action:ProtectedDateAction=reset?'restore-time':/^(move|reschedule)$/i.test(m![1])?'move':m![1].toLowerCase() as 'cancel'|'restore';
 const rest=reset?reset[1]:m![2];
 if(!validProjectDate(today)||!/^\s*:\s*/.test(rest))return 'clarify';
 const parts=rest.replace(/^\s*:\s*/,'').replace(/[.!?]$/,'').split('|').map(s=>s.trim());
 if(parts.length!==(action==='move'?3:2)||!named(parts[0])||action==='move'&&!validReminderTime(parts[2]))return 'clarify';
 const d=parts[1].toLowerCase(),date=d==='today'?today:d==='tomorrow'?shift(today,1):d;
 if(!validProjectDate(date)||date<today||date>shift(today,365))return 'clarify';
 return {title:parts[0],date,action,...(action==='move'?{clock:parts[2]}:{})};
}
export function protectedDateChoices(rows:readonly ProtectedTime[],request:ProtectedDateRequest,today:string,zone:string,now:number):ProtectedDateChoice[]{
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||profileDayKey(new Date(now),zone)!==today||!validProjectDate(request.date)||request.date<today||request.date>shift(today,365)||!named(request.title)||!['cancel','restore','move','restore-time'].includes(request.action)||request.action==='move'&&(!request.clock||!validReminderTime(request.clock)))return [];
 const day=new Date(request.date+'T00:00:00Z').getUTCDay()||7;
 const counts=new Map<string,number>();for(const row of rows)counts.set(row.id,(counts.get(row.id)??0)+1);
 return rows.flatMap(row=>{
  if(counts.get(row.id)!==1||!validProtectedTime(row)||!row.days?.includes(day)||row.day>request.date||!isDateAdjustableProtectedKind(row.kind)||
    norm(row.title)!==norm(request.title)||request.rowId&&row.id!==request.rowId||row.earlyEnds?.some(e=>e.date===request.date))return [];
  const cancelled=protectedDateCancelled(row,request.date);
  if(cancelled!==(request.action==='restore'))return [];
  if(request.action==='cancel'&&(row.cancelledDates?.length??0)>=366&&!row.cancelledDates?.some(c=>c.date===request.date))return [];
  const oldClock=protectedClockForDate(row,request.date),moved=rescheduledProtectedDates(row).some(r=>r.date===request.date);
  if(request.action==='restore-time'&&!moved)return [];
  if(request.action==='move'&&(request.clock===oldClock||(row.rescheduledDates?.length??0)>=366&&!row.rescheduledDates?.some(r=>r.date===request.date)))return [];
  const start=uniqueWallTimeDate(request.date,oldClock,zone);
  if(!start||start.getTime()<=now)return [];
  const choice:ProtectedDateChoice={source:row,date:request.date,start:start.toISOString(),end:new Date(start.getTime()+row.minutes*60000).toISOString()};
  if(request.action==='move'||request.action==='restore-time'){
   const newClock=request.action==='restore-time'?row.time:request.clock!;
   const newStart=uniqueWallTimeDate(request.date,newClock,zone);
   if(!newStart||newStart.getTime()<=now)return [];
   Object.assign(choice,{newClock,newStart:newStart.toISOString(),newEnd:new Date(newStart.getTime()+row.minutes*60000).toISOString()});
  }
  return [choice];
 }).sort((a,b)=>a.start.localeCompare(b.start)||a.source.id.localeCompare(b.source.id));
}
export function applyProtectedDateReview(rows:ProtectedTime[],seed:ProtectedDateSeed,choice:ProtectedDateChoice,owner:string,day:string,zone:string,now:number):ProtectedTime[]|null{
 if(seed.owner!==owner||seed.day!==day||seed.zone!==zone||seed.rows!==rows)return null;
 const exact=protectedDateChoices(rows,seed.request,day,zone,now).find(c=>JSON.stringify(c)===JSON.stringify(choice));
 if(!exact||!isDateAdjustableProtectedKind(exact.source.kind)||!exact.source.days)return null;
 const signature:ProtectedDateCancellation={date:exact.date,kind:exact.source.kind,fromDay:exact.source.day,clock:exact.source.time,minutes:exact.source.minutes,days:[...exact.source.days]};
 if(seed.request.action==='move'||seed.request.action==='restore-time'){
  const {rescheduledDates,...regular}=exact.source;
  const next=(rescheduledDates??[]).filter(r=>r.date!==exact.date);
  if(exact.newClock&&exact.newClock!==regular.time){
   const moved:ProtectedDateReschedule={...signature,newClock:exact.newClock};next.push(moved);
  }
  return applyReviewedProtectedTime(rows,exact.source,next.length?{...regular,rescheduledDates:next}:regular);
 }
 const {cancelledDates,...regular}=exact.source;
 const next=(cancelledDates??[]).filter(c=>c.date!==exact.date);
 if(seed.request.action==='cancel')next.push(signature);
 return applyReviewedProtectedTime(rows,exact.source,next.length?{...regular,cancelledDates:next}:regular);
}
