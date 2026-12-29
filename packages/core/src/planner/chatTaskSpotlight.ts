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
 if(/^(?:which|what) (?:of my )?tasks (?:did i (?:finish|complete|check off)|have i (?:finished|completed|checked off))(?: today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? (?:completed|done) tasks(?: (?:for )?today)?$/.test(s))return 'done';
 if(/^(?:which|what) (?:of my )?tasks (?:did i skip|have i skipped)(?: today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? skipped tasks(?: (?:for )?today)?$/.test(s))return 'skipped';
 if(/^(?:which|what) (?:important|urgent|marked urgent) tasks (?:do i (?:still )?have(?: left)?|are (?:still )?(?:open|left))(?: (?:for )?today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? (?:open )?(?:important|urgent|marked urgent) tasks(?: (?:for )?today)?$/.test(s)||/^what are my (?:important|urgent) tasks(?: today)?$/.test(s)||/^(?:which|what) tasks are marked (?:important|urgent)(?: today)?$/.test(s))return 'important';
 if(/^(?:which|what) (?:of my )?tasks (?:are (?:still )?(?:open|unfinished|pending|left)|do i (?:still )?have left)(?: today)?$/.test(s)||/^(?:show|list)(?: me)?(?: my)? (?:open|unfinished|pending) tasks(?: (?:for )?today)?$/.test(s))return 'open';
 if(/^(?:show|list)(?: me)?(?: my)? (?:light(?:[- ]effort)?|easy effort) tasks(?: (?:for )?today)?$/.test(s)||/^(?:which|what) tasks (?:have|are marked) (?:light|low) effort(?: today)?$/.test(s))return 'light';
 if(/^(?:show|list)(?: me)?(?: my)? short tasks(?: (?:for )?today)?$/.test(s)||/^(?:which|what) tasks (?:are|take) 25 minutes or less(?: today)?$/.test(s))return 'short';
 if(/^(?:show|list)(?: me)?(?: my)? tasks (?:needing|that need) details(?: (?:for )?today)?$/.test(s)||/^(?:which|what) tasks need details(?: today)?$/.test(s))return 'needs-details';
 return null;
}
export function taskSpotlightScopeCurrent(seed:TaskSpotlightSeed,owner:string,day:string,zone:string,now:Date):boolean{
 return !!owner&&seed.owner===owner&&seed.day===day&&seed.zone===zone&&Object.prototype.hasOwnProperty.call(selections,seed.kind)&&validProjectDate(day)&&validLifeQuestTimezone(zone)&&profileDayKey(now,zone)===day;
}
/** Exact loaded Today occurrence catalogue. Do not confuse an unavailable,
 * foreign-day or conflicting source with an empty matching selection. */
export function taskSpotlightRows(tasks:readonly HomeTaskItem[],day:string,kind:TaskSpotlightKind,now:Date):HomeTaskItem[]|null{
 if(!validProjectDate(day)||!Number.isFinite(now.getTime())||!Object.prototype.hasOwnProperty.call(selections,kind))return null;
 const ids=new Set<string>(),taskIds=new Set<string>();
 for(const task of tasks){
  if(!task.id||!task.task_id||ids.has(task.id)||taskIds.has(task.task_id)||task.occurrence_date!==day||typeof task.title!=='string'||!task.title.trim()||!['pending','done','skipped'].includes(task.status)||typeof task.important!=='boolean')return null;
  ids.add(task.id);taskIds.add(task.task_id);
 }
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
