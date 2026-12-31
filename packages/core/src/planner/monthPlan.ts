import {validLifeQuestTimezone} from './onboarding';
import {projectHorizon,projectHorizonRange} from './projectBrief';
import {laterProtectedDay,type ProtectedTime} from './protectedTime';
import {scopedUniqueWallTimeResolver} from '../notifications/studyReminders';
import type {ProjectCard} from './projects';
import type {HomeTaskItem} from '../home/taskOrdering';
import type {LaterAgendaRow} from './laterAgenda';

/** Exact read requests only; do not capture planning, task or study commands. */
export function monthPlanIntent(text:string):boolean{
 const n=text.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:please )?(?:(?:show|open|view|review) (?:me )?(?:my |the )?(?:saved plan|schedule|agenda|plan|responsibilities) (?:for |over |in )?(?:the )?next (?:30|thirty) days|what(?:'s| is) (?:on my plate|on my agenda|my schedule|my plan) (?:for |over |in )?(?:the )?next (?:30|thirty) days|what (?:do i have|am i doing) (?:for |over |in )?(?:the )?next (?:30|thirty) days)$/.test(n);
}
export const MONTH_PLAN_PAGE_LIMIT=10;
export type MonthPlanDay={day:string;near:boolean;tasks:number|null;study:number;deadlines:number;checkIns:number;protected:number;unresolvedProtected:number};
/** Counts are intentionally separate sources, not a total workload or
 * free-time claim. Beyond seven dates, only verified one-off starts count;
 * actual routine plans and earlier task continuations require the exact day. */
export function monthPlanDays(today:string,zone:string,near:readonly HomeTaskItem[],later:readonly LaterAgendaRow[]|null,cards:readonly ProjectCard[],protectedRows:readonly ProtectedTime[]):MonthPlanDay[]|null{
 const range=projectHorizonRange(today,'next30');
 if(!range||!validLifeQuestTimezone(zone))return null;
 const calendar=projectHorizon(cards,{kind:'all',range:{...range,period:'next30',scope:'all-dates'}},today,zone);
 if(!calendar)return null;
 const base=Date.parse(today+'T00:00:00Z'),resolve=scopedUniqueWallTimeResolver();
 return Array.from({length:30},(_,i)=>{
  const day=new Date(base+i*86400000).toISOString().slice(0,10),cardRows=calendar.days.find(r=>r.day===day)?.entries??[];
  const protectedOnDay=laterProtectedDay(protectedRows,day,zone,resolve);
  return {day,near:i<7,tasks:i<7?new Set(near.filter(r=>r.occurrence_date===day).map(r=>r.id)).size:later===null?null:new Set(later.filter(r=>r.day===day).map(r=>r.id)).size,
   study:cardRows.filter(r=>r.type==='study').length,deadlines:cardRows.filter(r=>r.type==='deadline').length,checkIns:cardRows.filter(r=>r.type==='check-in').length,
   protected:protectedOnDay.filter(r=>r.startsAt&&r.endsAt).length,unresolvedProtected:protectedOnDay.filter(r=>!r.startsAt||!r.endsAt).length};
 });
}
