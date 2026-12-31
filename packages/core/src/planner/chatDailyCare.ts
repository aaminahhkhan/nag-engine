import {normalizeChatClock,normalizeChatNamedDate} from './chatTimeWords';
import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {profileDayKey} from '../clock/profileDay';
import {careHistoryDateOffset,validCareHistoryPeriod,type CareHistoryPeriod,careMealLabels,type CareMealKind,type CareInput,type CareEntry} from './dailyCare';
export type CareReadTarget={date:string;view:'day'|'history';category:'all'|'water'|'sleep'|'meal';period?:CareHistoryPeriod};
export type ChatDailyCareReadSeed={owner:string;day:string;zone:string;target:CareReadTarget};
export type ChatDailyCareIntent={kind:'open'}|{kind:'read';target:CareReadTarget}|{kind:'clarify_read'}|{kind:'draft';input:CareInput}|{kind:'blank';recordKind:CareInput['kind']};
export type ChatDailyCareSeed={owner:string;day:string;zone:string;input:CareInput};
const logging=/^\s*(?:please\s+)?(?:log|record)\s+(?:my\s+)?(water|sleep|meal)\b/i;
const opening=/^\s*(?:please\s+)?(?:open|show|view)\s+(?:me\s+)?(?:my\s+)?((?:daily care|water and sleep|water & sleep)(?: log| history)?|water log|sleep log|water history|sleep history|meal log|meal history)\b/i;
const reading=/^\s*(?:please\s+)?(?:how much (water|sleep)|how many (meals)) did i (?:log|record)\b/i;
// Strong first-person report markers, not general feelings or suggestions.
// Explicit measurements/meal clock/interval language can be reviewed without
// demanding a command prefix. A vague conversation remains conversation.
const reportedWater=/^\s*i\s+(?:drank|had)\s+(\d+(?:\.\d+)?\s*(?:ml|lit(?:er|re)s?|l|cups?|glasses?|oz|ounces?)\s+(?:of\s+)?water)\b/i;
const reportedSleep=/^\s*i\s+slept\s+from(?=\s+(?:(?:today|yesterday|tomorrow)\b|(?:on\s+)?\d))/i;
const reportedMeal=/^\s*i\s+(?:had|ate)\s+(breakfast|lunch|dinner|(?:a\s+)?snack|another meal)(?=\s+(?:(?:today|yesterday|tomorrow|now)\b|(?:at|on)\s+\d))/i;
const naturalReading=/^\s*(?:please\s+)?(?:how much (water) did i drink|how much (sleep) did i get|how long did i (sleep)|how many (meals) did i (?:eat|have))\b/i;
function reportedCare(text:string):{kind:CareInput['kind'];body:string}|null{
 const water=reportedWater.exec(text);if(water){
  const amount=/^(\d+)\s*ml\s+(?:of\s+)?water$/i.exec(water[1]);
  return {kind:'water',body:amount?amount[1]+' mL '+text.slice(water[0].length).trim():''};
 }
 const sleep=reportedSleep.exec(text);if(sleep)return {kind:'sleep',body:text.slice(sleep[0].length).trim()};
 const meal=reportedMeal.exec(text);if(meal)return {kind:'meal',body:meal[1].replace(/^a\s+/i,'').replace(/^another meal$/i,'other')+' '+text.slice(meal[0].length).trim()};
 return null;
}
/** Prefix-first: keep private health details out of unsent chat drafts, even
 * if an incomplete or malformed command needs clarification. */
export function isPrivateCareText(text:string):boolean{return logging.test(text)||opening.test(text)||reading.test(text)||naturalReading.test(text)||reportedWater.test(text)||reportedSleep.test(text)||reportedMeal.test(text);}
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
/** Private read-only navigation uses exact profile dates. A named day is
 * never silently mapped to today; a supported 7/14/30-date period ends at
 * its explicit anchor. No care values enter the chat transcript. */
function readCareTarget(text:string,today:string,zone:string,now:Date):ChatDailyCareIntent|null{
 const open=opening.exec(text),question=reading.exec(text),natural=naturalReading.exec(text),match=open??question??natural;
 if(!match)return null;
 const invalid={kind:'clarify_read' as const};
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||profileDayKey(now,zone)!==today||/[;\r\n]/.test(text))return invalid;
 const subject=(match.slice(1).find(Boolean)??'').toLowerCase();
 const category=subject==='water'||subject.startsWith('water log')||subject==='water history'?'water':subject==='sleep'||subject.startsWith('sleep log')||subject==='sleep history'?'sleep':subject==='meals'||subject.startsWith('meal log')||subject==='meal history'?'meal':'all';
 let tail=text.slice(match[0].length).trim().replace(/[.!?]+$/,'').toLowerCase();
 let history=subject.endsWith('history'),period:CareHistoryPeriod=7;
 // Preserve the relative period and an optional exact historical end date.
 // Unsupported durations, extra clauses and future dates still fail closed.
 const periodMatch=/^(?:(?:(?:for|in|over) )?(?:the )?(?:last|latest|past) (7|seven|14|fourteen|30|thirty) days|(7|14|30)-day history)(?:\s+|$)/.exec(tail);
 if(periodMatch){
  const raw=periodMatch[1]??periodMatch[2];period=raw==='seven'?7:raw==='fourteen'?14:raw==='thirty'?30:Number(raw) as CareHistoryPeriod;
  history=true;tail=tail.slice(periodMatch[0].length).trim();
  if(tail&&!/^ending\s+(?:on\s+)?/.test(tail))return invalid;
 }else if(/^history\b/.test(tail)){history=true;tail=tail.replace(/^history\s*/,'');}
 if(history)tail=tail.replace(/^ending\s+(?:on\s+)?/,'');
 tail=tail.replace(/^(?:for|from|on)\s+/,'');
 if(!tail&&!history&&category==='all'&&open)return {kind:'open'};
 const date=!tail?today:careDate(tail,today)??normalizeChatNamedDate(tail);
 if(!date||!validProjectDate(date)||date>today||history&&!careHistoryDateOffset(date,1-period))return invalid;
 return {kind:'read',target:{date,view:history?'history':'day',category:history?'all':category,...(history&&period!==7?{period}:{})}};
}
export function validCareReadTarget(target:CareReadTarget,today:string):boolean{
 return !!target&&validProjectDate(today)&&validProjectDate(target.date)&&target.date<=today
  &&(target.view==='day'&&target.period===undefined&&['all','water','sleep','meal'].includes(target.category)||target.view==='history'&&target.category==='all'&&(target.period===undefined||validCareHistoryPeriod(target.period))&&!!careHistoryDateOffset(target.date,1-(target.period??7)));
}
export function sameChatCareReadScope(seed:ChatDailyCareReadSeed,owner:string,today:string,zone:string,now:Date):boolean{
 return !!owner&&seed.owner===owner&&seed.day===today&&seed.zone===zone&&validLifeQuestTimezone(zone)&&profileDayKey(now,zone)===today&&validCareReadTarget(seed.target,today);
}
/** Record only explicit past measurements/intervals. Ambiguous commands open
 * a blank private editor, not a guessed measurement, interval or reminder. */
export function parseChatDailyCare(message:string,today:string,zone:string,now:Date):ChatDailyCareIntent|null{
 const text=message.trim();
 const match=logging.exec(text),reported=match?null:reportedCare(text);
 if(!match&&!reported)return readCareTarget(text,today,zone,now);
 const recordKind=reported?.kind??match![1].toLowerCase() as CareInput['kind'],blank={kind:'blank' as const,recordKind};
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||profileDayKey(now,zone)!==today||/[;\r\n]/.test(text))return blank;
 const body=reported?reported.body.replace(/[.!]$/,'').trim():text.slice(match![0].length).replace(/^\s*:\s*/,'').trim();
 if(recordKind==='water'){
  const water=/^(\d{1,5})\s*ml\s+(?:at\s+)?(.+)$/i.exec(body);
  if(!water||Number(water[1])<1||Number(water[1])>10000)return blank;
  const moment=water[2].trim().toLowerCase()==='now'?{day:today,time:new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)}:exactMoment(water[2],today);
  if(!moment)return blank;
  return {kind:'draft',input:{kind:'water',day:moment.day,time:moment.time,ml:String(Number(water[1]))}};
 }
 if(recordKind==='meal'){
  const meal=/^(breakfast|lunch|dinner|snack|other(?: meal)?)\s+(?:at\s+)?(.+)$/i.exec(body);
  if(!meal)return blank;
  const kind=meal[1].toLowerCase().replace('other meal','other');
  if(!Object.prototype.hasOwnProperty.call(careMealLabels,kind))return blank;
  const moment=meal[2].trim().toLowerCase()==='now'?{day:today,time:new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)}:exactMoment(meal[2],today);
  if(!moment)return blank;
  return {kind:'draft',input:{kind:'meal',meal:kind as CareMealKind,...moment}};
 }
 const sleep=/^(?:from\s+)?(.+?)\s+to\s+(.+)$/i.exec(body);
 const start=sleep&&exactMoment(sleep[1],today),wake=sleep&&exactMoment(sleep[2],today);
 if(!start||!wake)return blank;
 return {kind:'draft',input:{kind:'sleep',startDay:start.day,startTime:start.time,wakeDay:wake.day,wakeTime:wake.time}};
}
export function blankChatCareInput(kind:CareInput['kind']):CareInput{
 return kind==='water'?{kind,day:'',time:'',ml:''}:kind==='meal'?{kind,day:'',time:'',meal:''}:{kind,startDay:'',startTime:'',wakeDay:'',wakeTime:''};
}
export function sameChatCareScope(seed:ChatDailyCareSeed,owner:string,today:string,zone:string,now:Date):boolean{
 return !!owner&&seed.owner===owner&&seed.day===today&&seed.zone===zone&&validProjectDate(today)&&validLifeQuestTimezone(zone)&&profileDayKey(now,zone)===today;
}
/** Identical timestamp and measured amount is a repeat. Different amounts at
 * the same minute are still possible; exact separate records can be entered manually. */
export function duplicateChatCareEntry(entry:CareEntry,existing:readonly CareEntry[]):boolean{
 return entry.kind==='water'?existing.some(row=>row.kind==='water'&&row.at===entry.at&&row.ml===entry.ml):entry.kind==='meal'?existing.some(row=>row.kind==='meal'&&row.meal===entry.meal&&row.at===entry.at):existing.some(row=>row.kind==='sleep'&&row.startsAt===entry.startsAt&&row.endsAt===entry.endsAt);
}
