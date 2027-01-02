import type { HomeTaskItem } from '../home/taskOrdering';
import {taskMissingPlanDetails} from './agendaTaskFilter';
import {profileDayKey} from '../clock/profileDay';
import {nextLocalDayBoundary} from './agendaDayPreview';
import {activeStudyBlocks} from './taskMove';
import {studySessionClock,studyClockNeedsReview,type StudySession} from './studyWeek';
import {validProjectDate,type ProjectCard} from './projects';
import {learningPathSummary,validLearningPath,type LearningStep} from './learningPath';
import {isFocusSession,focusRemainingMs} from './focusSession';

type PlannerTask = Pick<HomeTaskItem, 'id' | 'title' | 'status' | 'important' | 'duration_min' | 'scheduled_at'> & Partial<Pick<HomeTaskItem,'schedule_time'|'occurrence_date'>>;
export type FreeTimeChoice = ({reservedRestMinutes?:number} & (
  | { kind: 'task'; task: PlannerTask; minutesAvailable: number }
  | {kind:'unknown_commitment';task:PlannerTask;reason:'time'|'duration';minutesAvailable:0}
  | { kind: 'rest' | 'rest_buffer' | 'no_fit' | 'missing_duration' | 'next_commitment'; minutesAvailable: number }));

const MINUTE = 60_000;

export function chooseFreeTimeTask<T extends PlannerTask>(
  tasks: readonly T[],
  now: Date,
  freeUntil: Date,
  options: { rest?: boolean; reserveFirstMinutes?:number; excludedIds?: ReadonlySet<string>; timeZone?:string; commitments?: readonly { starts_at: string; ends_at: string }[] } = {}
): FreeTimeChoice {
  const current = now.getTime();
  let end = freeUntil.getTime();
  if (!Number.isFinite(current) || !Number.isFinite(end) || end <= current) {
    return { kind: 'no_fit', minutesAvailable: 0 };
  }
  if(options.timeZone){
    try{end=Math.min(end,nextLocalDayBoundary(now,options.timeZone));}
    catch{return {kind:'no_fit',minutesAvailable:0};}
  }
  const today=options.timeZone?profileDayKey(now,options.timeZone):null;
  const startOf = (task: PlannerTask) => task.scheduled_at ? new Date(task.scheduled_at).getTime() : NaN;
  const pending = tasks.filter(task=>task.status==='pending'&&(!today||!task.occurrence_date||task.occurrence_date===today));
  const yesterday=today?new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10):null;
  const carryover=tasks.filter(task=>!!yesterday&&task.status==='pending'&&task.occurrence_date===yesterday&&
    (!task.scheduled_at||profileDayKey(task.scheduled_at!,options.timeZone!)===yesterday));
  const fixed=[...pending,...carryover].filter(task=>!!(task.scheduled_at||task.schedule_time));
  const unknownTime=fixed.find(task=>!Number.isFinite(startOf(task)));
  const unknownEnd=fixed.find(task=>startOf(task)<=current&&taskMissingPlanDetails(task).duration);
  const blocks = (options.commitments ?? []).flatMap(({starts_at, ends_at}) => {
    const start = Date.parse(starts_at), finish = Date.parse(ends_at);
    return Number.isFinite(start) && Number.isFinite(finish) && finish > start ? [{start,finish}] : [];
  });
  const nextStudy = blocks.reduce((earliest, block) => block.start > current ? Math.min(earliest, block.start) : earliest, Infinity);
  const next = fixed.reduce((earliest, task) => {
    const start = startOf(task);
    return start > current ? Math.min(earliest, start) : earliest;
  }, nextStudy);
  const gap = Math.max(0, Math.floor((Math.min(end, next) - current) / MINUTE));
  if (options.rest) return {kind:'rest',minutesAvailable:unknownTime||unknownEnd?0:gap};
  if(unknownTime)return {kind:'unknown_commitment',task:unknownTime,reason:'time',minutesAvailable:0};
  if(unknownEnd)return {kind:'unknown_commitment',task:unknownEnd,reason:'duration',minutesAvailable:0};
  if (blocks.some(block=>block.start<=current && block.finish>current) || fixed.some(task=>{
    const start=startOf(task);
    return start<=current && start+(task.duration_min ?? 0)*MINUTE>current;
  })) return {kind:'next_commitment',minutesAvailable:0};
  const preferred = options.reserveFirstMinutes ?? 0;
  const reservedRestMinutes = Number.isInteger(preferred)&&preferred>=1&&preferred<=120 ? Math.min(gap,preferred) : 0;
  const minutesAvailable = gap-reservedRestMinutes;
  const available = {minutesAvailable,...(reservedRestMinutes?{reservedRestMinutes}:{})};
  if(reservedRestMinutes && !minutesAvailable) return {kind:'rest_buffer',...available};

  const candidates = pending.filter(task=>!task.scheduled_at&&!task.schedule_time&&!options.excludedIds?.has(task.id));
  const hasDuration = (task: PlannerTask) =>
    !taskMissingPlanDetails(task).duration;
  // A short buffer keeps the suggestion from consuming the entire gap.
  const sorted = candidates
    .filter((task) => hasDuration(task) && task.duration_min! + 2 <= minutesAvailable)
    .sort((a, b) =>
      Number(b.important) - Number(a.important) ||
      (a.duration_min! - b.duration_min!)
    );
  if (sorted[0]) return { kind: 'task', task: sorted[0], ...available };
  if (next < end) return {kind:'next_commitment',...available};
  if (candidates.some((task) => !hasDuration(task))) return {kind:'missing_duration',...available};
  return {kind:'no_fit',...available};
}


export const freeTimeStudyKey=(cardId:string,sessionId:string)=>'study:'+JSON.stringify([cardId,sessionId]);
export type FreeTimeStudyChoice={kind:'study';cardId:string;exam:string;deadline:string;session:StudySession;minutesAvailable:number;reservedRestMinutes?:number;nearDeadline:boolean};
export const freeTimeLearningKey=(cardId:string,stepId:string)=>'learning:'+JSON.stringify([cardId,stepId]);
export type FreeTimeLearningChoice={kind:'learning';cardId:string;project:string;deadline:string;step:LearningStep & {minutes:number};minutesAvailable:number;reservedRestMinutes?:number};
export function sameFreeTimeLearning(a:FreeTimeLearningChoice,b:FreeTimeLearningChoice):boolean{
 return a.cardId===b.cardId&&a.project===b.project&&a.deadline===b.deadline&&JSON.stringify(a.step)===JSON.stringify(b.step);
}
export type FreeTimeActivityChoice=FreeTimeChoice|FreeTimeStudyChoice|FreeTimeLearningChoice|{kind:'study_clock_review';minutesAvailable:0;reservedRestMinutes?:never}|{kind:'focus_in_progress';cardId:string;title:string;minutesAvailable:0;reservedRestMinutes?:never};

/** One advisory activity, not a new appointment or reward. Use the very same
 * rest, fixed task, private reservation and profile-midnight budget for both
 * dated study and Agenda tasks. Explicit important tasks win; a saved exam
 * within three days can take precedence over ordinary tasks. Otherwise offer
 * study when no task fits. A valid authored, ready learning step is the last
 * fallback, never ahead of today's fitting work. Nothing creates an appointment. */
export function chooseFreeTimeActivity<T extends PlannerTask>(
 tasks:readonly T[],cards:readonly ProjectCard[],now:Date,freeUntil:Date,
 options:{rest?:boolean;reserveFirstMinutes?:number;excludedIds?:ReadonlySet<string>;timeZone:string;commitments?:readonly {starts_at:string;ends_at:string}[]}
):FreeTimeActivityChoice {
 const day=Number.isFinite(now.getTime())?profileDayKey(now,options.timeZone):null;
 const base=chooseFreeTimeTask(tasks,now,freeUntil,{...options,commitments:[...activeStudyBlocks(cards,now,options.timeZone),...(options.commitments??[])]});
 if(options.rest||!day)return base;
 // The stored timer is evidence of an active countdown, not proof that the
 // person is working. Protect that time from *additional* quick suggestions.
 // Paused, elapsed and explicitly-ended timers do not occupy future time.
 if(Number.isFinite(freeUntil.getTime())&&freeUntil>now){
  const running=cards.find(card=>!card.completed&&!card.archived&&isFocusSession(card.focusSession)&&card.focusSession.endAtMs!==null&&focusRemainingMs(card.focusSession,now.getTime())>0);
  if(running)return {kind:'focus_in_progress',cardId:running.id,title:running.title,minutesAvailable:0};
 }
 const active=cards.filter(card=>card.kind==='exam'&&!card.completed&&!card.archived);
 if(active.some(card=>(card.studyPlan?.sessions??[]).some(session=>session.day===day&&!session.complete&&studySessionClock(session)&&
   (studyClockNeedsReview(session,options.timeZone)||!Number.isSafeInteger(session.minutes)||session.minutes<1||session.minutes>240))))return {kind:'study_clock_review',minutesAvailable:0};
 if(base.kind==='unknown_commitment'||base.kind==='rest'||base.kind==='rest_buffer'||base.minutesAvailable<3||
   base.kind==='task'&&base.task.important||cards.some(card=>!!card.focusSession))return base;
 const rows=active.flatMap(card=>{
  if(card.dueDate&&card.dueDate<day)return [];
  const days=card.dueDate?(Date.parse(card.dueDate+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000:Infinity;
  return (card.studyPlan?.sessions??[]).filter(session=>session.day===day&&!session.complete&&session.onAgenda&&!studySessionClock(session)&&!options.excludedIds?.has(freeTimeStudyKey(card.id,session.id))&&
    Number.isSafeInteger(session.minutes)&&session.minutes>=1&&session.minutes<=240&&session.minutes+2<=base.minutesAvailable)
    .map(session=>({cardId:card.id,exam:card.title,deadline:card.dueDate,session,days}));
 }).sort((a,b)=>a.days-b.days||a.session.minutes-b.session.minutes||a.cardId.localeCompare(b.cardId)||a.session.id.localeCompare(b.session.id));
 const next=rows[0];
 if(next&&(base.kind!=='task'||next.days<=3))return {kind:'study',cardId:next.cardId,exam:next.exam,deadline:next.deadline,session:{...next.session},nearDeadline:next.days<=3,
  minutesAvailable:base.minutesAvailable,...(base.reservedRestMinutes?{reservedRestMinutes:base.reservedRestMinutes}:{})};
 if(base.kind==='task')return base;
 // The roadmap is the owner's own work, not something X invents. Targets
 // are deadlines, not appointments; passed project deadlines or inconsistent
 // target dates need review. Exclude duplicate same-day Agenda work, even if
 // already checked, and never take an unchecked/future prerequisite as done.
 const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
 const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
 const titles=new Set(tasks.filter(task=>!task.occurrence_date||task.occurrence_date===day).map(task=>key(task.title)));
 const learning=cards.flatMap(card=>{
  const path=card.learningPath;
  if(card.kind!=='project'||card.completed||card.archived||!card.id||counts.get(card.id)!==1||!card.title.trim()||
     card.dueDate&&(!validProjectDate(card.dueDate)||card.dueDate<day)||!path||!validLearningPath(path))return [];
  return learningPathSummary(path).ready.flatMap(step=>{
   if(step.minutes===null||step.minutes+2>base.minutesAvailable||titles.has(key(step.title))||
     options.excludedIds?.has(freeTimeLearningKey(card.id,step.id))||
     step.targetDate&&card.dueDate&&step.targetDate>card.dueDate||
     !step.prerequisites.every(id=>path.some(p=>p.id===id&&!!p.completedOn&&p.completedOn<=day)))return [];
   return [{card,step:{...step,minutes:step.minutes,prerequisites:[...step.prerequisites]}}];
  });
 }).sort((a,b)=>(a.step.targetDate||a.card.dueDate||'9999').localeCompare(b.step.targetDate||b.card.dueDate||'9999')||
    Number(b.card.important===true)-Number(a.card.important===true)||a.step.minutes-b.step.minutes||a.card.id.localeCompare(b.card.id)||a.step.id.localeCompare(b.step.id));
 const found=learning[0];if(!found)return base;
 return {kind:'learning',cardId:found.card.id,project:found.card.title,deadline:found.card.dueDate,step:found.step,
  minutesAvailable:base.minutesAvailable,...(base.reservedRestMinutes?{reservedRestMinutes:base.reservedRestMinutes}:{})};
}
