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
export type MonthRoutineDay={day:string;planned:number;saved:number;exceptions:number;unresolved:number};
export type MonthPlanDay={day:string;near:boolean;tasks:number|null;study:number;deadlines:number;checkIns:number;targets?:number;protected:number;unresolvedProtected:number;routine?:MonthRoutineDay|null};
/** An atomic aggregate must describe precisely the 23 later profile dates.
 * No titles, times, mutable entries or partial date arrays are accepted. */
export function parseMonthRoutineSummary(value:unknown,owner:string,today:string,zone:string):MonthRoutineDay[]|null{
 const range=projectHorizonRange(today,'next30');
 if(!range||!owner||!validLifeQuestTimezone(zone)||!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>,base=Date.parse(today+'T00:00:00Z'),day=(i:number)=>new Date(base+i*86400000).toISOString().slice(0,10);
 if(Object.keys(r).sort().join(',')!=='days,end_day,owner_id,start_day,today,zone'||r.owner_id!==owner||r.today!==today||r.zone!==zone||r.start_day!==day(7)||r.end_day!==range.end||!Array.isArray(r.days)||r.days.length!==23)return null;
 const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 const rows:MonthRoutineDay[]=[];
 for(let i=0;i<23;i++){
  const row=r.days[i];
  if(!row||typeof row!=='object'||Object.keys(row).sort().join(',')!=='day,exceptions,planned,saved,unresolved'||row.day!==day(i+7)||!count(row.planned)||!count(row.saved)||!count(row.exceptions)||!count(row.unresolved)||row.exceptions>row.saved)return null;
  rows.push({day:row.day,planned:row.planned,saved:row.saved,exceptions:row.exceptions,unresolved:row.unresolved});
 }
 return rows;
}
/** Counts are intentionally separate sources, not a total workload or
 * free-time claim. Beyond seven dates, verified one-off starts and independently
 * verified routine starts stay separate; earlier continuations require exact day. */
export function monthPlanDays(today:string,zone:string,near:readonly HomeTaskItem[],later:readonly LaterAgendaRow[]|null,cards:readonly ProjectCard[],protectedRows:readonly ProtectedTime[],routineSummary?:readonly MonthRoutineDay[]|null):MonthPlanDay[]|null{
 const range=projectHorizonRange(today,'next30');
 if(!range||!validLifeQuestTimezone(zone))return null;
 const calendar=projectHorizon(cards,{kind:'all',range:{...range,period:'next30',scope:'all-dates'}},today,zone);
 if(!calendar)return null;
 const base=Date.parse(today+'T00:00:00Z'),resolve=scopedUniqueWallTimeResolver();
 return Array.from({length:30},(_,i)=>{
  const day=new Date(base+i*86400000).toISOString().slice(0,10),cardRows=calendar.days.find(r=>r.day===day)?.entries??[];
  const targets=cardRows.filter(r=>r.type==='target').length;
  const protectedOnDay=laterProtectedDay(protectedRows,day,zone,resolve);
  return {day,near:i<7,tasks:i<7?new Set(near.filter(r=>r.occurrence_date===day).map(r=>r.id)).size:later===null?null:new Set(later.filter(r=>r.day===day).map(r=>r.id)).size,
   study:cardRows.filter(r=>r.type==='study').length,deadlines:cardRows.filter(r=>r.type==='deadline').length,checkIns:cardRows.filter(r=>r.type==='check-in').length,...(targets?{targets}:{}),
   protected:protectedOnDay.filter(r=>r.startsAt&&r.endsAt).length,unresolvedProtected:protectedOnDay.filter(r=>!r.startsAt||!r.endsAt).length,...(i>=7&&routineSummary!==undefined?{routine:routineSummary?.find(r=>r.day===day)??null}:{})};
 });
}
