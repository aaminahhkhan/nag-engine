import {normalizeChatClock} from './chatTimeWords';
import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {profileDayKey} from '../clock/profileDay';
import type {CareInput,CareEntry} from './dailyCare';
export type ChatDailyCareIntent={kind:'open'}|{kind:'draft';input:CareInput}|{kind:'blank';recordKind:CareInput['kind']};
export type ChatDailyCareSeed={owner:string;day:string;zone:string;input:CareInput};
const logging=/^\s*(?:please\s+)?(?:log|record)\s+(?:my\s+)?(water|sleep)\b/i;
const opening=/^\s*(?:please\s+)?(?:open|show|view)\s+(?:my\s+)?(?:daily care|water and sleep|water & sleep|water log|sleep log)\b/i;
/** Prefix-first: keep private health details out of unsent chat drafts, even
 * if an incomplete or malformed command needs clarification. */
export function isPrivateCareText(text:string):boolean{return logging.test(text)||opening.test(text);}
export function privateCareHistoryDraft(text:string):string{return isPrivateCareText(text)?'':text;}
const daySource='(?:today|yesterday|(?:on\\s+)?\\d{4}-\\d{2}-\\d{2})';
function careDate(text:string,today:string):string|null{
 if(!validProjectDate(today))return null;
 const value=text.trim().toLowerCase();
 if(value==='today')return today;
 if(value==='yesterday'){const date=new Date(today+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-1);const result=date.toISOString().slice(0,10);return validProjectDate(result)?result:null;}
 const iso=value.replace(/^on\s+/,'');
 return validProjectDate(iso)&&iso<=today?iso:null;
}
function exactMoment(text:string,today:string):{day:string;time:string}|null{
 const first=new RegExp('^('+daySource+')\\s+(?:at\\s+)?(.+)$','i').exec(text);
 const last=new RegExp('^(.+?)\\s+('+daySource+')$','i').exec(text);
 const pair=first?{day:first[1],time:first[2]}:last?{day:last[2],time:last[1]}:null;
 if(!pair)return null;
 const day=careDate(pair.day,today),time=normalizeChatClock(pair.time);
 return day&&time?{day,time}:null;
}
/** Record only explicit past measurements/intervals. Ambiguous commands open
 * a blank private editor, not a guessed measurement, interval or reminder. */
export function parseChatDailyCare(message:string,today:string,zone:string,now:Date):ChatDailyCareIntent|null{
 const text=message.trim();
 const match=logging.exec(text);
 if(!match)return opening.test(text)?{kind:'open'}:null;
 const recordKind=match[1].toLowerCase() as CareInput['kind'],blank={kind:'blank' as const,recordKind};
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||profileDayKey(now,zone)!==today||/[;\r\n]/.test(text))return blank;
 const body=text.slice(match[0].length).replace(/^\s*:\s*/,'').trim();
 if(recordKind==='water'){
  const water=/^(\d{1,5})\s*ml\s+(?:at\s+)?(.+)$/i.exec(body);
  if(!water||Number(water[1])<1||Number(water[1])>10000)return blank;
  const moment=water[2].trim().toLowerCase()==='now'?{day:today,time:new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)}:exactMoment(water[2],today);
  if(!moment)return blank;
  return {kind:'draft',input:{kind:'water',day:moment.day,time:moment.time,ml:String(Number(water[1]))}};
 }
 const sleep=/^(?:from\s+)?(.+?)\s+to\s+(.+)$/i.exec(body);
 const start=sleep&&exactMoment(sleep[1],today),wake=sleep&&exactMoment(sleep[2],today);
 if(!start||!wake)return blank;
 return {kind:'draft',input:{kind:'sleep',startDay:start.day,startTime:start.time,wakeDay:wake.day,wakeTime:wake.time}};
}
export function blankChatCareInput(kind:CareInput['kind']):CareInput{
 return kind==='water'?{kind,day:'',time:'',ml:''}:{kind,startDay:'',startTime:'',wakeDay:'',wakeTime:''};
}
export function sameChatCareScope(seed:ChatDailyCareSeed,owner:string,today:string,zone:string,now:Date):boolean{
 return !!owner&&seed.owner===owner&&seed.day===today&&seed.zone===zone&&validProjectDate(today)&&validLifeQuestTimezone(zone)&&profileDayKey(now,zone)===today;
}
/** Identical timestamp and measured amount is a repeat. Different amounts at
 * the same minute are still possible; exact separate records can be entered manually. */
export function duplicateChatCareEntry(entry:CareEntry,existing:readonly CareEntry[]):boolean{
 return entry.kind==='water'?existing.some(row=>row.kind==='water'&&row.at===entry.at&&row.ml===entry.ml):existing.some(row=>row.kind==='sleep'&&row.startsAt===entry.startsAt&&row.endsAt===entry.endsAt);
}
