import {previewAgendaBatch,type AgendaPlanSnapshot} from './agendaBatchSchedule';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {profileDayKey} from '../clock/profileDay';
import {normalizeChatClockRange,CHAT_CLOCK_SOURCE,CHAT_DAY_SOURCE,resolveChatTaskDay,normalizeChatDateCommas} from './chatTimeWords';
import {weeklyOverviewContainsDate} from './weeklyOverview';
import type {NamedStudyBlock} from './taskMove';
import type {LifeSlot} from './lifeDay';
import type {ProjectCard} from './projects';
import {studySessionClock} from './studyWeek';

const minute=60000,spacingMinutes=10;
export type OpenTimeWindow={start:string;end:string;rest:number};
export type OpenTimeGap={startAt:string;endAt:string;minutes:number};
export type AgendaOpenTime={day:string;zone:string;checkedAt:string;window:OpenTimeWindow;gaps:OpenTimeGap[];fixed:LifeSlot[];needsDetails:string[];untimed:number;untimedStudy:number;totalMinutes:number;spacingMinutes:number};
export type PlanningDayOffset=0|1|2|3|4|5|6;
export type OpenTimeChatRequest={offset:PlanningDayOffset;window?:{start:string;end:string};purpose?:'conflicts'}|'clarify';
/** Resolve the user's exact date against the current verified profile day.
 * The existing relative forms remain unchanged; named dates need a live
 * anchor and must be within the seven-day planner. */
export function planningDateOffset(dateText:string|undefined,today?:string):PlanningDayOffset|null{
 const text=(dateText??'today').trim().toLowerCase();
 if(text==='today')return 0;
 if(text==='tomorrow')return 1;
 if(!today)return null;
 const day=resolveChatTaskDay(text,today);
 if(!day||!weeklyOverviewContainsDate(today,day))return null;
 return Math.round((Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000) as PlanningDayOffset;
}
export function parseWholeDayPlanningChat(message:string,today:string):{offset:PlanningDayOffset}|'clarify'|null{
 const pattern='(?:please )?plan (?:my day(?: with tasks and study)?|tasks (?:and|\\+) study)';
 const normalized=normalizeChatDateCommas(message.trim().replace(/\s+/g,' '));
 const match=new RegExp('^'+pattern+'(?: ('+CHAT_DAY_SOURCE+'))?[.?!]?$','i').exec(normalized);
 if(match){const offset=planningDateOffset(match[1],today);return offset===null?'clarify':{offset};}
 // Match only an explicit date-like malformed request, not a separate
 // existing natural-language timed day-window command.
 return new RegExp('^'+pattern+' (?:on |yesterday|next week|this week|tomorrow|today)\\b','i').test(normalized)&&!/(?:from|between)\s/i.test(normalized)?'clarify':null;
}
/** Only explicit read-only availability requests, not ordinary planning or
 * statements that the user is currently free. A missing window stays blank. */
export function parseOpenTimeChat(message:string,today?:string):OpenTimeChatRequest|null{
 const command='(?:please )?(?:when am i free|(?:check|show(?: me)?) (?:my )?(?:open|free|unassigned) time|find (?:my )?open time)';
 const normalized=normalizeChatDateCommas(message.trim().replace(/\s+/g,' '));
 const overlapCommand='(?:please )?(?:(?:check|review|show(?: me)?) (?:my )?(?:time overlaps|schedule overlaps|overlapping commitments)|do i have (?:any )?(?:time overlaps|overlapping commitments|schedule conflicts))';
 const overlaps=new RegExp('^'+overlapCommand+'(?: ('+CHAT_DAY_SOURCE+'))?[.?!]?$','i').exec(normalized);
 if(overlaps){const offset=planningDateOffset(overlaps[1],today);return offset===null?'clarify':{offset,purpose:'conflicts'};}
 const bare=new RegExp('^'+command+'(?: ('+CHAT_DAY_SOURCE+'))?[.?!]?$','i').exec(normalized);
 if(bare){const offset=planningDateOffset(bare[1],today);return offset===null?'clarify':{offset};}
 const full=new RegExp('^'+command+'(?: ('+CHAT_DAY_SOURCE+'))? (?:from|between) ('+CHAT_CLOCK_SOURCE+') (?:to|and) ('+CHAT_CLOCK_SOURCE+')[.?!]?$','i').exec(normalized);
 if(full){const offset=planningDateOffset(full[1],today),window=normalizeChatClockRange(full[2],full[3]);return offset!==null&&window?{offset,window}:'clarify';}
 return new RegExp('^'+command+'\\b','i').test(normalized)||new RegExp('^'+overlapCommand+'\\b','i').test(normalized)?'clarify':null;
}
/** Read-only, conservative openings on one chosen future window. Use the
 * existing snapshot's canonical absolute times, validated by the batch reader.
 * Untimed work is not fabricated into a reservation. Unresolved timed rows
 * prevent any claim of open time. No scheduling, reward, or state mutation. */
export function inspectAgendaOpenTime(snapshot:AgendaPlanSnapshot,now:Date,window:OpenTimeWindow,blocks:readonly NamedStudyBlock[],cards:readonly ProjectCard[]=[]):AgendaOpenTime|{error:string}{
 if(snapshot.day===snapshot.today&&cards.some(c=>c.focusSession?.endAtMs!==null&&(c.focusSession?.endAtMs??0)>now.getTime()))return {error:'Finish or pause the open focus session before checking today’s available hours.'};
 const untimedStudy=cards.filter(c=>c.kind==='exam'&&!c.archived&&!c.completed).flatMap(c=>c.studyPlan?.sessions??[]).filter(s=>s.day===snapshot.day&&!s.complete&&!studySessionClock(s)).length;
 const timed=snapshot.rows.filter(r=>r.at!==null||r.clock!==null);
 const untimed=snapshot.rows.filter(r=>r.day===snapshot.day&&r.at===null&&r.clock===null).length;
 const projection=previewAgendaBatch({...snapshot,rows:timed},now,window,blocks);
 if('error'in projection)return projection;
 const start=uniqueWallTimeDate(snapshot.day,window.start,snapshot.zone),end=uniqueWallTimeDate(snapshot.day,window.end,snapshot.zone);
 if(!start||!end||profileDayKey(now,snapshot.zone)!==snapshot.today)return {error:'Choose a valid window on your current calendar.'};
 const lo=start.getTime(),hi=end.getTime(),restEnd=lo+window.rest*minute;
 const fixed=projection.fixed.filter(r=>Date.parse(r.endAt)+spacingMinutes*minute>lo&&Date.parse(r.startAt)-spacingMinutes*minute<hi);
 if(window.rest&&fixed.some(r=>Date.parse(r.startAt)<restEnd&&Date.parse(r.endAt)>lo))return {error:'Your rest overlaps a saved commitment. Choose another start or rest length.'};
 const result:AgendaOpenTime={day:snapshot.day,zone:snapshot.zone,checkedAt:snapshot.at,window:{...window},gaps:[],fixed,needsDetails:projection.needsDetails,untimed,untimedStudy,totalMinutes:0,spacingMinutes};
 if(result.needsDetails.length)return result;
 const intervals=fixed.map(r=>({lo:Math.max(lo,Date.parse(r.startAt)-spacingMinutes*minute),hi:Math.min(hi,Date.parse(r.endAt)+spacingMinutes*minute)})).filter(r=>r.hi>r.lo).sort((a,b)=>a.lo-b.lo);
 let cursor=restEnd;
 const add=(a:number,b:number)=>{if(b<=a)return;const minutes=(b-a)/minute;if(!Number.isSafeInteger(minutes))return;result.gaps.push({startAt:new Date(a).toISOString(),endAt:new Date(b).toISOString(),minutes});result.totalMinutes+=minutes;};
 for(const interval of intervals){if(interval.hi<=cursor)continue;add(cursor,interval.lo);cursor=Math.max(cursor,interval.hi);}
 add(cursor,hi);return result;
}

/** Revalidate the exact opening against a fresh owner/calendar snapshot.
 * Changing even one boundary requires another explicit selection. Convert
 * absolute endpoints back to the same profile wall times, never device time. */
export function selectVerifiedOpenTime(previous:AgendaOpenTime,chosen:OpenTimeGap,fresh:AgendaOpenTime,now:Date):OpenTimeWindow|null{
 if(previous.day!==fresh.day||previous.zone!==fresh.zone||
  JSON.stringify(previous.window)!==JSON.stringify(fresh.window)||previous.needsDetails.length||fresh.needsDetails.length||
  !Number.isFinite(now.getTime())||!Number.isFinite(Date.parse(previous.checkedAt))||
  now.getTime()-Date.parse(previous.checkedAt)>5*minute||Date.parse(previous.checkedAt)>now.getTime()||
  profileDayKey(new Date(previous.checkedAt),previous.zone)!==profileDayKey(now,previous.zone)||
  profileDayKey(new Date(fresh.checkedAt),fresh.zone)!==profileDayKey(now,fresh.zone))return null;
 const exact=(g:OpenTimeGap)=>g.startAt===chosen.startAt&&g.endAt===chosen.endAt&&g.minutes===chosen.minutes;
 if(!previous.gaps.some(exact)||!fresh.gaps.some(exact)||Date.parse(chosen.startAt)<now.getTime()+minute||chosen.minutes<1)return null;
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:fresh.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const start=clock.format(new Date(chosen.startAt)),end=clock.format(new Date(chosen.endAt));
 if(uniqueWallTimeDate(fresh.day,start,fresh.zone)?.getTime()!==Date.parse(chosen.startAt)||
  uniqueWallTimeDate(fresh.day,end,fresh.zone)?.getTime()!==Date.parse(chosen.endAt))return null;
 return {start,end,rest:0};
}
