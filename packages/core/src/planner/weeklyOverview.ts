import {agendaTimeline,type TimelineEntry} from './agendaTimeline';
import {validProjectDate,type ProjectCard} from './projects';
import type {ProtectedTime} from './protectedTime';
import type {HomeTaskItem} from '../home/taskOrdering';

/** Read-only exact intents; "plan my week" is not silently interpreted as a recap. */
export function weeklyOverviewIntent(message:string):boolean{
 const normalized=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:(?:show|open|review) (?:my |the )?(?:week|weekly (?:overview|schedule|agenda)|next (?:seven|7) days)|what(?:'s| is) (?:on my plate|my schedule|my plan) (?:this week|(?:in )?the next (?:seven|7) days)|what (?:do i have|am i doing) this week)$/.test(normalized);
}
export type WeeklyOverviewDay={day:string;entries:TimelineEntry[];openTasks:number;checkedTasks:number;skippedTasks:number;studyBlocks:number;studyMinutes:number;protectedWindows:number;deadlines:number};
export function weeklyOverview(tasks:readonly HomeTaskItem[],cards:readonly ProjectCard[],personal:readonly ProtectedTime[],today:string,zone:string):WeeklyOverviewDay[]{
 if(!validProjectDate(today))return [];
 const at=Date.parse(today+'T00:00:00Z');
 const allStudy=cards.map(card=>card.studyPlan?{...card,studyPlan:{...card.studyPlan,sessions:card.studyPlan.sessions.map(session=>({...session,onAgenda:true}))}}:card);
 // Reuse the real Agenda time projection rather than separately interpreting
 // stored wall clocks. This recap includes unlinked study blocks as well.
 const timeline=agendaTimeline(tasks,allStudy,[],today,zone,personal);
 return Array.from({length:7},(_,i)=>{
  const day=new Date(at+i*86400000).toISOString().slice(0,10),entries=timeline.filter(row=>row.day===day);
  const task=entries.filter(row=>row.source==='task'),study=entries.filter(row=>row.source==='study');
  return {day,entries,openTasks:task.filter(row=>row.status==='pending').length,checkedTasks:task.filter(row=>row.status==='done').length,
   skippedTasks:task.filter(row=>row.status==='skipped').length,studyBlocks:study.length,
   studyMinutes:study.filter(row=>row.status==='pending').reduce((sum,row)=>sum+(row.duration??0),0),
   protectedWindows:entries.filter(row=>row.source==='personal').length,deadlines:entries.filter(row=>row.source==='deadline').length};
 });
}
