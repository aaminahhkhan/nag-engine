import {agendaTimeline,type TimelineEntry} from './agendaTimeline';
import {validProjectDate,type ProjectCard} from './projects';
import {CHAT_NAMED_DATE_SOURCE,normalizeChatNamedDate,hasChatCalendarDateHint} from './chatTimeWords';
import {laterAgendaOffset} from './laterAgenda';
import type {NamedStudyBlock} from './taskMove';
import type {ProtectedTime} from './protectedTime';
import type {HomeTaskItem} from '../home/taskOrdering';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';

/** Read-only exact intents; "plan my week" is not silently interpreted as a recap. */
export function weeklyOverviewIntent(message:string):boolean{
 const normalized=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:(?:show|open|review) (?:my |the )?(?:week|weekly (?:overview|schedule|agenda)|next (?:seven|7) days)|what(?:'s| is) (?:on my plate|my schedule|my plan) (?:this week|(?:in )?the next (?:seven|7) days)|what (?:do i have|am i doing) this week)$/.test(normalized);
}
export type DatedOverviewIntent={kind:'day';day:string;outstanding?:true}|{kind:'outside';day:string}|{kind:'later-tasks'|'later-plan';day:string}|{kind:'clarify'};
const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const relativeNumbers:Record<string,number>={a:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
const relativeDate=/^in (\d{1,3}|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (day|days|week|weeks)$/;
/** A dated read reuses the exact Agenda horizon. No loose date extraction
 * from task commands and no interpretation of ambiguous "next Friday". */
export function datedOverviewIntent(message:string,today:string):DatedOverviewIntent|null{
 if(!validProjectDate(today))return null;
 const n=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 if(/^(?:what(?:'s| is) (?:due|still due) today|what do i still have to do today|show (?:me )?(?:my )?(?:outstanding work|work due) today)$/.test(n))return {kind:'day',day:today,outstanding:true};
 const m=/^(what (?:do i have|am i doing|should i do|can i do|tasks do i have)|what(?:'s| is) (?:on my plate|my schedule|my plan|on my agenda)|(?:show|open|review) (?:me )?(?:my |the )?(?:schedule|agenda|saved plan|plan|later tasks|tasks)(?: for)?) (?:on |for )?(.+)$/.exec(n);
 if(!m)return null;
 const requested=m[2],taskOnly=/\btasks\b/.test(m[1]),advice=/^what (?:should|can) i do$/.test(m[1]);
 const relative=relativeDate.exec(requested);
 const dateSyntax=new RegExp('^(?:tomorrow|today|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\\d{4}-\\d{2}-\\d{2}|'+CHAT_NAMED_DATE_SOURCE+')$','i');
 if(!dateSyntax.test(requested)&&!relative&&requested!=='the day after tomorrow')return hasChatCalendarDateHint('on '+requested)||/^in .+\b(?:days?|weeks?|months?|years?)\b/.test(requested)?{kind:'clarify'}:null;
 if(requested==='today'&&/^(what (?:should|can) i do|show (?:me )?(?:my |the )?(?:agenda|plan)) today$/.test(n))return null;
 if(requested.startsWith('next ')||requested.startsWith('this '))return {kind:'clarify'};
 const date=new Date(today+'T00:00:00Z');
 let day:string;
 if(relative){
  const count=relativeNumbers[relative[1]]??Number(relative[1]);
  if(!Number.isInteger(count)||count<1||(count===1?relative[2].endsWith('s'):!relative[2].endsWith('s')))return {kind:'clarify'};
  date.setUTCDate(date.getUTCDate()+count*(relative[2].startsWith('week')?7:1));
  day=date.toISOString().slice(0,10);
 }else if(requested==='today'||requested==='tomorrow'||requested==='the day after tomorrow'){
  date.setUTCDate(date.getUTCDate()+(requested==='tomorrow'?1:requested==='the day after tomorrow'?2:0));day=date.toISOString().slice(0,10);
 }else if(weekdays.includes(requested)){
  date.setUTCDate(date.getUTCDate()+(weekdays.indexOf(requested)-date.getUTCDay()+7)%7);day=date.toISOString().slice(0,10);
 }else if(validProjectDate(requested)){day=requested;}else {const exact=normalizeChatNamedDate(requested);if(!exact)return {kind:'clarify'};day=exact;}
 const distance=(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
 return distance>=0&&distance<7?{kind:'day',day}:!advice&&laterAgendaOffset(today,day)!==null?{kind:taskOnly?'later-tasks':'later-plan',day}:{kind:'outside',day};
}
export function weeklyOverviewContainsDate(today:string,day:string):boolean{
 if(!validProjectDate(today)||!validProjectDate(day))return false;
 const offset=(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
 return Number.isInteger(offset)&&offset>=0&&offset<7;
}
export type DatedTimelineFocus={owner:string;today:string;zone:string;date?:string;back?:'home'|'chat'};
export type TimelineCalendarScope={owner:string;today:string;zone:string;ready:boolean};
/** Only an explicit re-open may rebind an old date to a newly confirmed
 * profile calendar. Never reuse a foreign selection, infer another date,
 * or permit a stale snapshot/past date to become actionable. */
export function reopenDatedTimelineFocus(previous:DatedTimelineFocus|undefined,scope:TimelineCalendarScope,now:Date):DatedTimelineFocus|null{
 if(!previous?.date||!scope.ready||!scope.owner||previous.owner!==scope.owner||!validLifeQuestTimezone(scope.zone)||!validLifeQuestTimezone(previous.zone)||
    !weeklyOverviewContainsDate(previous.today,previous.date)||
    !weeklyOverviewContainsDate(scope.today,previous.date)||
    profileDayKey(now,scope.zone)!==scope.today||
    (previous.today===scope.today&&previous.zone===scope.zone))return null;
 return {...previous,owner:scope.owner,today:scope.today,zone:scope.zone,date:previous.date};
}
export type WeeklyOverviewEntry=TimelineEntry&{linkedToAgenda?:boolean};
export type WeeklyOverviewDay={day:string;entries:WeeklyOverviewEntry[];openTasks:number;checkedTasks:number;skippedTasks:number;studyBlocks:number;studyMinutes:number;protectedWindows:number;deadlines:number;checkIns?:number};
export function weeklyOverview(tasks:readonly HomeTaskItem[],cards:readonly ProjectCard[],personal:readonly ProtectedTime[],today:string,zone:string,privateReminders:readonly NamedStudyBlock[]=[]):WeeklyOverviewDay[]{
 if(!validProjectDate(today))return [];
 const at=Date.parse(today+'T00:00:00Z');
 const linkedStudyKeys=new Set(cards.flatMap(card=>(card.studyPlan?.sessions??[]).filter(session=>session.onAgenda).map(session=>JSON.stringify(['study',card.id,session.id]))));
 const allStudy=cards.map(card=>card.studyPlan?{...card,studyPlan:{...card.studyPlan,sessions:card.studyPlan.sessions.map(session=>({...session,onAgenda:true}))}}:card);
 // Reuse the real Agenda time projection rather than separately interpreting
 // stored wall clocks. This recap includes unlinked study blocks as well.
 const timeline=agendaTimeline(tasks,allStudy,[],today,zone,personal,privateReminders);
 return Array.from({length:7},(_,i)=>{
  const day=new Date(at+i*86400000).toISOString().slice(0,10),entries:WeeklyOverviewEntry[]=timeline.filter(row=>row.day===day).map(row=>row.source==='study'?{...row,linkedToAgenda:linkedStudyKeys.has(row.key)}:row);
  const task=entries.filter(row=>row.source==='task'),study=entries.filter(row=>row.source==='study'),checkIns=entries.filter(row=>row.source==='check-in').length;
  return {day,entries,openTasks:task.filter(row=>row.status==='pending').length,checkedTasks:task.filter(row=>row.status==='done').length,
   skippedTasks:task.filter(row=>row.status==='skipped').length,studyBlocks:study.length,
   studyMinutes:study.filter(row=>row.status==='pending').reduce((sum,row)=>sum+(row.duration??0),0),
   protectedWindows:entries.filter(row=>row.source==='personal'||row.source==='private-reminder').length,deadlines:entries.filter(row=>row.source==='deadline').length,...(checkIns?{checkIns}:{})};
 });
}

/** A daily answer separates work from fixed time, and doesn't turn completed
 * records, protected time or private reminders into outstanding tasks. */
export function outstandingDaySections(day:WeeklyOverviewDay){
 const work=day.entries.filter(row=>row.status==='pending'&&(row.source==='task'||row.source==='study'||row.source==='deadline'));
 const schedule=day.entries.filter(row=>row.source==='personal'||row.source==='private-reminder');
 const recorded=day.entries.filter(row=>(row.source==='task'||row.source==='study')&&row.status!=='pending');
 const checkIns=day.entries.filter(row=>row.source==='check-in'&&row.status==='info');
 return {work,schedule,recorded,...(checkIns.length?{checkIns}:{}),taskCount:work.filter(row=>row.source==='task').length,
  studyCount:work.filter(row=>row.source==='study').length,deadlineCount:work.filter(row=>row.source==='deadline').length};
}

/** Explicit read-only workload request, not a capacity forecast or a plan. */
export function weeklyWorkloadIntent(message:string):boolean{
 const clean=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:(?:show|review|check|list) (?:me )?(?:my |the )?(?:weekly workload|workload (?:this week|for the next (?:7|seven) days))|how (?:busy|packed) is my week|how much (?:work|study and work) (?:do i have|is planned) this week|what(?:'s| is) my workload this week)$/.test(clean);
}
export type WorkloadDay={day:string;taskMinutes:number;studyMinutes:number;unknownCount:number;openCount:number};
/** Count only open task/study estimates from the same saved timeline. Time
 * reservations and deadlines are shown separately, not guessed as work.
 * A sum of estimates is not elapsed time (overlap), availability or capacity. */
export function dayWorkload(day:WeeklyOverviewDay):WorkloadDay{
 const result:WorkloadDay={day:day.day,taskMinutes:0,studyMinutes:0,unknownCount:0,openCount:0};
 for(const row of day.entries){
  if(row.status!=='pending'||row.day!==day.day||row.source!=='task'&&row.source!=='study')continue;
  result.openCount++;
  if(!Number.isInteger(row.duration)||row.duration!<1||row.duration!>1440){result.unknownCount++;continue;}
  if(row.source==='task')result.taskMinutes+=row.duration!;
  else result.studyMinutes+=row.duration!;
 }
 return result;
}
