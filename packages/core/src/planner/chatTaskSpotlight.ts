import {filterAgendaTasks,taskMissingPlanDetails,type AgendaTaskView,type AgendaWorkFilter} from './agendaTaskFilter';
import {sortTasksUrgentFirst,type HomeTaskItem} from '../home/taskOrdering';
import {profileDayKey} from '../clock/profileDay';
import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';

export type TaskSpotlightKind='open'|'done'|'skipped'|'important'|'light'|'short'|'needs-details';
export type TaskSpotlightSeed={owner:string;day:string;zone:string;kind:TaskSpotlightKind};
type Selection={view:AgendaTaskView;work:AgendaWorkFilter;heading:string;description:string};
const selections:Record<TaskSpotlightKind,Selection>={
 open:{view:'pending',work:'any',heading:'Open tasks',description:'Tasks you haven’t checked off or skipped.'},
 done:{view:'done',work:'any',heading:'Completed tasks',description:'Tasks you checked off today.'},
 skipped:{view:'skipped',work:'any',heading:'Skipped tasks',description:'Tasks you skipped today.'},
 important:{view:'pending',work:'important',heading:'Important tasks left',description:'These are the open tasks you marked important.'},
 light:{view:'pending',work:'light',heading:'Light-effort tasks',description:'Open tasks you gave an effort of 1–2.'},
 short:{view:'pending',work:'short',heading:'Short tasks',description:'Open tasks with a saved estimate of 25 minutes or less.'},
 'needs-details':{view:'pending',work:'needs-details',heading:'Tasks needing details',description:'Open tasks missing an estimate, or with a time that needs checking.'},
};
export function taskSpotlightSelection(kind:TaskSpotlightKind):Selection{return selections[kind];}
/** Explicit, read-only today queries. Do not reinterpret natural time offers,
 * task mutations, future-date questions or requests for advice. */
export function taskSpotlightIntent(message:string):TaskSpotlightKind|null{
 if(/[;\r\n]/.test(message))return null;
 const s=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'').trim();
 // These bounded everyday questions ask for saved statuses, not advice,
 // task creation or a report about dates other than the current profile day.
 // The original quick action is a compact summary, not a spotlight.
 if(/^what(?:'s| is) left (?:for )?today$/.test(s))return null;
 const natural=s.replace(/^x,? /,'').replace(/ please$/,'');
 if(/^(?:(?:show|tell) me )?what(?:'s| is) (?:still )?(?:pending|unfinished|open|left)(?: on (?:my )?(?:agenda|task list|to-do list|list))? (?:for )?today$/.test(natural)
   ||/^what (?:do i still (?:need|have) to (?:do|finish|complete)|(?:haven't|have not) i (?:done|finished|completed|checked off)|have i not (?:done|finished|completed|checked off)) today$/.test(natural)
   ||/^what are my (?:pending|unfinished|open|remaining) tasks (?:for )?today$/.test(natural))return 'open';
 if(/^what (?:have i checked off|did i check off|did i get done) today$/.test(natural)||/^what are my (?:completed|done|checked-off) tasks (?:for )?today$/.test(natural))return 'done';
 if(/^what (?:did i skip|have i skipped) today$/.test(natural)||/^what are my skipped tasks (?:for )?today$/.test(natural))return 'skipped';

 if(/^(?:which|what) (?:of my )?tasks (?:did i (?:finish|complete|check off)|have i (?:finished|completed|checked off))(?: today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? (?:completed|done) tasks(?: (?:for )?today)?$/.test(s))return 'done';
 if(/^(?:which|what) (?:of my )?tasks (?:did i skip|have i skipped)(?: today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? skipped tasks(?: (?:for )?today)?$/.test(s))return 'skipped';
 if(/^(?:which|what) (?:important|urgent|marked urgent) tasks (?:do i (?:still )?have(?: left)?|are (?:still )?(?:open|left))(?: (?:for )?today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? (?:open )?(?:important|urgent|marked urgent) tasks(?: (?:for )?today)?$/.test(s)||/^what are my (?:important|urgent) tasks(?: today)?$/.test(s)||/^(?:which|what) tasks are marked (?:important|urgent)(?: today)?$/.test(s))return 'important';
 if(/^(?:which|what) (?:of my )?tasks (?:are (?:still )?(?:open|unfinished|pending|left)|do i (?:still )?have left)(?: today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? (?:open|unfinished|pending) tasks(?: (?:for )?today)?$/.test(s))return 'open';
 if(/^(?:show|list)(?: me)?(?: my)? (?:light(?:[- ]effort)?|easy effort) tasks(?: (?:for )?today)?$/.test(s)||/^(?:which|what) tasks (?:have|are marked) (?:light|low) effort(?: today)?$/.test(s))return 'light';
 if(/^(?:show|list)(?: me)?(?: my)? short tasks(?: (?:for )?today)?$/.test(s)||/^(?:which|what) tasks (?:are|take) 25 minutes or less(?: today)?$/.test(s))return 'short';
 if(/^(?:show|list)(?: me)?(?: my)? tasks (?:needing|that need) details(?: (?:for )?today)?$/.test(s)||/^(?:which|what) tasks need details(?: today)?$/.test(s))return 'needs-details';
 return null;
}
/** The chat bubble stays short; the panel shows the exact matching rows.
 * No count is inferred from names, estimates or other kinds of commitment. */
export function taskSpotlightReply(kind:TaskSpotlightKind,count:number):string{
 if(kind==='open')return count===0?'No unchecked tasks are saved for today. Other commitments are separate.':
  count===1?'You have one unchecked task in today’s Agenda. Here it is.':`You have ${count} unchecked tasks in today’s Agenda. Here are the first few.`;
 if(kind==='done')return count===0?'No tasks are marked done in today’s Agenda.':count===1?'One task is marked done today. Here it is.':`${count} tasks are marked done today. Here are the first few.`;
 if(kind==='skipped')return count===0?'No tasks are marked skipped in today’s Agenda.':count===1?'One task is marked skipped today. Here it is.':`${count} tasks are marked skipped today. Here are the first few.`;
 return 'Here’s what matches today. Your Agenda stays as it is.';
}
export function taskSpotlightScopeCurrent(seed:TaskSpotlightSeed,owner:string,day:string,zone:string,now:Date):boolean{
 return !!owner&&seed.owner===owner&&seed.day===day&&seed.zone===zone&&Object.prototype.hasOwnProperty.call(selections,seed.kind)&&validProjectDate(day)&&validLifeQuestTimezone(zone)&&profileDayKey(now,zone)===day;
}
/** Exact loaded Today occurrence catalogue. Do not confuse an unavailable,
 * foreign-day or conflicting source with an empty matching selection. */
export function validTodayTaskSource(tasks:readonly HomeTaskItem[],day:string,now:Date):boolean{
 if(!validProjectDate(day)||!Number.isFinite(now.getTime()))return false;
 const ids=new Set<string>(),taskIds=new Set<string>();
 for(const task of tasks){
  if(!task.id||!task.task_id||ids.has(task.id)||taskIds.has(task.task_id)||task.occurrence_date!==day||typeof task.title!=='string'||!task.title.trim()||!['pending','done','skipped'].includes(task.status)||typeof task.important!=='boolean')return false;
  ids.add(task.id);taskIds.add(task.task_id);
 }
 return true;
}
export function taskSpotlightRows(tasks:readonly HomeTaskItem[],day:string,kind:TaskSpotlightKind,now:Date):HomeTaskItem[]|null{
 if(!Object.prototype.hasOwnProperty.call(selections,kind)||!validTodayTaskSource(tasks,day,now))return null;
 const pick=selections[kind];
 return filterAgendaTasks(sortTasksUrgentFirst(tasks,now),pick.view,'',pick.work);
}

/** A past/settled occurrence is evidence, not a request to repair a clock.
 * A missing instant is always explicit; never turn a saved wall time into
 * an asserted alarm or tell the user that checked/skipped work needs action. */
export function taskSpotlightTimeLabel(task:HomeTaskItem):string{
 const details=taskMissingPlanDetails(task),clock=task.schedule_time?.slice(0,5);
 if(details.clock)return task.status==='pending'?'Time needs review':clock?'Saved time '+clock+' (unverified)':'Saved time unverified';
 return clock||'No fixed time';
}
