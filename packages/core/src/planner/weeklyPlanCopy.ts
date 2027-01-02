import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import type {WeeklyOverviewDay,WeeklyOverviewEntry} from './weeklyOverview';

export type PlanCopyScope = {day?:string;includeProtected:boolean};
const sourceName={task:'Task',study:'Study',deadline:'Deadline',roadmap:'Roadmap target','check-in':'X check-in',personal:'Protected time'} as const;
const statusName={pending:'Open',done:'Checked',skipped:'Skipped',info:'Scheduled'} as const;
// Keep authored names readable without allowing line breaks, control bytes or
// directional overrides to impersonate another record in the plain text file.
function oneLine(value:string){return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();}
function included(row:WeeklyOverviewEntry,options:PlanCopyScope):boolean{
 return row.source==='task'||row.source==='study'||row.source==='deadline'||row.source==='roadmap'||(options.includeProtected&&row.source==='personal');
}
/** A reviewable plain-text copy of saved planning rows, never a calendar import.
 * Intentionally leaves medication, prayer, X personal follow-ups and hidden data
 * out. Titles can still be private; nothing shares or uploads the file. */
export function weeklyPlanCopy(days:readonly WeeklyOverviewDay[],zone:string,options:PlanCopyScope){
 if(!validLifeQuestTimezone(zone)||days.length!==7||days.some((d,i)=>!validProjectDate(d.day)||Date.parse(d.day+'T00:00:00Z')!==Date.parse(days[0].day+'T00:00:00Z')+i*86400000))return null;
 const selected=options.day?days.filter(d=>d.day===options.day):days;
 if(!selected.length)return null;
 const lines=['LIFEQUEST · SAVED PLAN',selected.length===1?selected[0].day:selected[0].day+' to '+selected.at(-1)!.day,'Profile timezone: '+zone,'Saved snapshot only. No inferred availability, unsaved work, or projected future routines.','Includes tasks, study, deadlines and roadmap targets'+(options.includeProtected?' and protected time.':'. Protected time omitted.'),'Private reminders, prayers, and X check-ins are omitted.',''];
 let count=0;const keys=new Set<string>();
 for(const day of selected){
  lines.push(day.day);
  let entries=0;
  for(const row of day.entries){
   if(row.day!==day.day||keys.has(row.key))return null;
   keys.add(row.key);
   if(!included(row,options))continue;
   const name=sourceName[row.source as keyof typeof sourceName],duration=Number.isInteger(row.duration)&&row.duration!>0?row.duration+' min':null;
   const parts=[row.clockNeedsReview?'Clock needs review':row.time?row.time+(row.endTime?'–'+row.endTime:''):'No time chosen',name+': '+oneLine(row.title),row.source==='personal'?'Reserved':row.source==='deadline'?'Due':row.source==='roadmap'?'Personal target · no time reserved':statusName[row.status],duration??(row.source==='task'||row.source==='study'?'No estimate':null),row.source==='study'&&row.linkedToAgenda===false?'Cards only':row.source==='roadmap'&&row.roadmap?oneLine(row.roadmap.cardTitle):null].filter(Boolean);
   lines.push('  '+parts.join(' · '));entries++;count++;
  }
  if(!entries)lines.push('  No included saved entries');
  lines.push('');
 }
 const text=lines.join('\n');
 if(text.length>500000)return null;
 return {text,count,filename:'lifequest-plan-'+selected[0].day+(selected.length>1?'-to-'+selected.at(-1)!.day:'')+'.txt'};
}
