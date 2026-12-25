import {agendaTimeline,type TimelineEntry} from './agendaTimeline';
import {validProjectDate,type ProjectCard} from './projects';
import {CHAT_NAMED_DATE_SOURCE,normalizeChatNamedDate,hasChatCalendarDateHint} from './chatTimeWords';
import {laterAgendaOffset} from './laterAgenda';
import type {NamedStudyBlock} from './taskMove';
import type {ProtectedTime} from './protectedTime';
import type {HomeTaskItem} from '../home/taskOrdering';

/** Read-only exact intents; "plan my week" is not silently interpreted as a recap. */
export function weeklyOverviewIntent(message:string):boolean{
 const normalized=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:(?:show|open|review) (?:my |the )?(?:week|weekly (?:overview|schedule|agenda)|next (?:seven|7) days)|what(?:'s| is) (?:on my plate|my schedule|my plan) (?:this week|(?:in )?the next (?:seven|7) days)|what (?:do i have|am i doing) this week)$/.test(normalized);
}
export type DatedOverviewIntent={kind:'day';day:string}|{kind:'outside';day:string}|{kind:'later-tasks'|'later-plan';day:string}|{kind:'clarify'};
const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
/** A dated read reuses the exact Agenda horizon. No loose date extraction
 * from task commands and no interpretation of ambiguous "next Friday". */
export function datedOverviewIntent(message:string,today:string):DatedOverviewIntent|null{
 if(!validProjectDate(today))return null;
 const n=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 const m=/^(what (?:do i have|am i doing|should i do|can i do|tasks do i have)|what(?:'s| is) (?:on my plate|my schedule|my plan|on my agenda)|(?:show|open|review) (?:me )?(?:my |the )?(?:schedule|agenda|saved plan|plan|later tasks|tasks)(?: for)?) (?:on |for )?(.+)$/.exec(n);
 if(!m)return null;
 const requested=m[2],taskOnly=/\btasks\b/.test(m[1]),savedPlan=/\bsaved plan\b/.test(m[1]);
 const dateSyntax=new RegExp('^(?:tomorrow|today|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\\d{4}-\\d{2}-\\d{2}|'+CHAT_NAMED_DATE_SOURCE+')$','i');
 if(!dateSyntax.test(requested))return hasChatCalendarDateHint('on '+requested)?{kind:'clarify'}:null;
 if(requested==='today'&&/^(what (?:should|can) i do|show (?:me )?(?:my |the )?(?:agenda|plan)) today$/.test(n))return null;
 if(requested.startsWith('next ')||requested.startsWith('this '))return {kind:'clarify'};
 const date=new Date(today+'T00:00:00Z');
 let day:string;
 if(requested==='today'||requested==='tomorrow'){
  date.setUTCDate(date.getUTCDate()+(requested==='tomorrow'?1:0));day=date.toISOString().slice(0,10);
 }else if(weekdays.includes(requested)){
  date.setUTCDate(date.getUTCDate()+(weekdays.indexOf(requested)-date.getUTCDay()+7)%7);day=date.toISOString().slice(0,10);
 }else if(validProjectDate(requested)){day=requested;}else {const exact=normalizeChatNamedDate(requested);if(!exact)return {kind:'clarify'};day=exact;}
 const distance=(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
 return distance>=0&&distance<7?{kind:'day',day}:(taskOnly||savedPlan)&&laterAgendaOffset(today,day)!==null?{kind:savedPlan?'later-plan':'later-tasks',day}:{kind:'outside',day};
}
export function weeklyOverviewContainsDate(today:string,day:string):boolean{
 if(!validProjectDate(today)||!validProjectDate(day))return false;
 const offset=(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
 return Number.isInteger(offset)&&offset>=0&&offset<7;
}
export type WeeklyOverviewEntry=TimelineEntry&{linkedToAgenda?:boolean};
export type WeeklyOverviewDay={day:string;entries:WeeklyOverviewEntry[];openTasks:number;checkedTasks:number;skippedTasks:number;studyBlocks:number;studyMinutes:number;protectedWindows:number;deadlines:number};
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
  const task=entries.filter(row=>row.source==='task'),study=entries.filter(row=>row.source==='study');
  return {day,entries,openTasks:task.filter(row=>row.status==='pending').length,checkedTasks:task.filter(row=>row.status==='done').length,
   skippedTasks:task.filter(row=>row.status==='skipped').length,studyBlocks:study.length,
   studyMinutes:study.filter(row=>row.status==='pending').reduce((sum,row)=>sum+(row.duration??0),0),
   protectedWindows:entries.filter(row=>row.source==='personal'||row.source==='private-reminder').length,deadlines:entries.filter(row=>row.source==='deadline').length};
 });
}
