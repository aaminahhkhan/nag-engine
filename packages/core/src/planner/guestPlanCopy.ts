import {decodeGuestPlan,type GuestPlanTask} from './guestPlan';
import {validProjectDate} from './projects';
import {WEEKDAY_LABELS} from './routineDays';
// A plain-text, human-readable local copy, not an importable backup.
// The original guest installation ID, task IDs and pending account IDs
// deliberately never appear in the generated document.
const MAX_COPY_CHARS=1_000_000;
export type GuestPlanCopy={text:string;filename:string;localCount:number;importedCount:number;datedChecks:number;pendingCount:number};
export function guestPlanCopy(raw:string|null,installation:string,day:string,includeImported:boolean):GuestPlanCopy{
 if(!validProjectDate(day))throw Error('A valid local date is required.');
 const plan=decodeGuestPlan(raw,installation),imported=includeImported?plan.importArchive??[]:[];
 const pending=new Set((plan.pendingImports??[]).map(r=>r.task.id));
 let datedChecks=0,chars=0;const lines:string[]=[];
 const add=(line:string)=>{chars+=line.length+1;if(chars>MAX_COPY_CHARS)throw Error('This copy is too large to save safely without omitting records. Your saved plan is unchanged.');lines.push(line);};
 const ordered=(a:GuestPlanTask,b:GuestPlanTask)=>a.occurrenceDate.localeCompare(b.occurrenceDate)||(a.scheduleTime||'99:99').localeCompare(b.scheduleTime||'99:99')||a.title.localeCompare(b.title);
 const write=(task:GuestPlanTask,extra?:string)=>{
  add('');add('Task: '+JSON.stringify(task.title));add((task.kind==='routine'?'Routine starts: ':'Original date: ')+task.occurrenceDate);
  if(task.kind==='routine')add('Repeats: '+[...new Set(task.routineDays)].sort((a,b)=>a-b).map(d=>WEEKDAY_LABELS[d-1]).join(', '));
  add('Local time: '+(task.scheduleTime||'Not set')+' | Estimate: '+(task.durationMinutes===null?'Not set':task.durationMinutes+' min')+' | Effort: '+task.effort+'/5 | Priority: '+(task.important?'Yes':'No'));
  const dates=task.kind==='routine'?task.completedDays??[]:task.completedOn?[task.completedOn]:[];
  datedChecks+=dates.length;
  if(task.completed&&(task.kind==='routine'||!dates.length))add('Earlier local check: date not recorded.');
  if(dates.length){add('Recorded local checks ('+dates.length+'):');for(let i=0;i<dates.length;i+=6)add(dates.slice(i,i+6).join(', '));}
  else if(!task.completed)add('No dated local checks recorded.');
  if(extra)add(extra);
 };
 add('LifeQuest — private offline plan');add('Reviewed local date: '+day);add('Local: '+plan.tasks.length+' | Imported originals: '+imported.length);
 add('');add('SAVED ON THIS DEVICE');
 for(const task of [...plan.tasks].sort(ordered))write(task,pending.has(task.id)?'Import awaiting confirmation; the local copy is retained.':undefined);
 if(includeImported){add('');add('IMPORTED ORIGINALS (local history only)');for(const entry of [...imported].sort((a,b)=>ordered(a.task,b.task)))write(entry.task,'Original import confirmed; reviewed target date: '+(entry.targetDate??'Not recorded')+'.');}
 add('');add('Local checkmarks are not account rewards or proof of completed work. This is a personal record, not a restorable backup.');
 return {text:lines.join('\n')+'\n',filename:'lifequest-offline-plan-'+day+'.txt',localCount:plan.tasks.length,importedCount:imported.length,datedChecks,pendingCount:pending.size};
}
