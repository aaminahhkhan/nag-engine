import type {LearningStep} from './learningPath';
import type { ChapterImport } from './chatSyllabus';
import type { FocusLogRecord,FocusSession } from './focusSession';
import type { ProjectFileEvidence } from './fileEvidence';
import type {ProjectReference} from './projectReferences';
import type {ProjectTaskLink} from './projectTaskLinks';
import type {ProjectAchievementLink} from './projectAchievementLinks';
import type { ExamChapter, RevisionSchedule, RevisionRound, PausedRevisionRound } from './revisionPlan';
import type { StudyPlan, StudySession } from './studyWeek';

export type ProjectInput = { title: string; kind: 'exam' | 'project'; dueDate: string; nextStep: string; important?: boolean; checkInOn?: string };
export type ProjectProgress = { id: string; date: string; note: string; recordedOn?:string; reportedStudyMinutes?:number; revisionRound?: RevisionRound; focusLog?:FocusLogRecord };
export type RevisionQuestion = { id: string; prompt: string; answer: string; explanation?:string; chapterId?: string; schedule?: RevisionSchedule; choices?: string[]; correctChoice?: number };
export type ProjectArchive={day:string;zone:string};
export type ProjectCard = ProjectInput & { archived?:ProjectArchive; id: string; progress: ProjectProgress[]; completed?: boolean; studyPlan?: StudyPlan; fileEvidence?: ProjectFileEvidence; references?:ProjectReference[]; taskLinks?:ProjectTaskLink[]; achievementLinks?:ProjectAchievementLink[]; revisionQuestions?: RevisionQuestion[]; pausedRevision?:PausedRevisionRound; chapters?: ExamChapter[]; syllabusImports?: ChapterImport[]; focusSession?: FocusSession;learningPath?:LearningStep[] };

export function validProjectDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateProject(input: ProjectInput): { value: ProjectInput } | { error: string } {
  const title = input.title.trim();
  const dueDate = input.dueDate.trim();
  const nextStep = input.nextStep.trim();
  if(input.checkInOn!==undefined&&(typeof input.checkInOn!=='string'||input.checkInOn!==''&&!validProjectDate(input.checkInOn)))return {error:'Enter a real X check-in date as YYYY-MM-DD, or leave it blank.'};
  if (!title || title.length > 100) return { error: 'Enter a name of up to 100 characters.' };
  if (dueDate && !validProjectDate(dueDate)) return { error: 'Enter a real date as YYYY-MM-DD, or leave it blank.' };
  if (nextStep.length > 200) return { error: 'Keep the next step under 200 characters.' };
  if (input.important !== undefined && typeof input.important !== 'boolean') return { error: 'Choose a valid importance setting.' };
  return { value: { title, dueDate, nextStep, kind: input.kind, ...(input.important === undefined ? {} : {important:input.important}), ...(input.checkInOn===undefined?{}:{checkInOn:input.checkInOn}) } };
}

// A follow-up is an explicitly chosen profile-calendar day, not a deadline or
// a scheduled alarm. Existing elapsed dates may be retained when editing
// unrelated fields; only a new date is restricted to the upcoming year.
export function validProjectCheckInChange(next:string|undefined,previous:string|undefined,today:string):boolean{
  if(next===undefined||next===''||next===previous)return true;
  if(!validProjectDate(next)||!validProjectDate(today)||next<today)return false;
  return (Date.parse(next+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000<=365;
}

// Read-only projection shared by Agenda and other exact date views. A chosen
// follow-up never implies a task, deadline, clock, outcome or reserved time.
export function savedProjectCheckIns(cards:readonly ProjectCard[],start:string,end=start):ProjectCard[]{
 if(!validProjectDate(start)||!validProjectDate(end)||end<start)return [];
 const ids=new Map<string,number>();for(const card of cards)ids.set(card.id,(ids.get(card.id)??0)+1);
 return cards.filter(card=>!!card.id&&ids.get(card.id)===1&&!card.archived&&!card.completed&&
   !!card.title.trim()&&['exam','project'].includes(card.kind)&&!!card.checkInOn&&validProjectDate(card.checkInOn)&&card.checkInOn>=start&&card.checkInOn<=end)
  .sort((a,b)=>a.checkInOn!.localeCompare(b.checkInOn!)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}

/** The exact, authored calendar dates across active cards. Passing a date
 * does not make a promise broken or imply that any work was missed. */
export type ProjectFollowUpGroup = 'today'|'earlier'|'upcoming';
export function projectFollowUpReview(cards:readonly ProjectCard[],today:string|null):{group:ProjectFollowUpGroup;card:ProjectCard}[]|null{
 if(!today||!validProjectDate(today))return null;
 const saved=savedProjectCheckIns(cards,'0001-01-01','9999-12-31');
 const rows=saved.map(card=>({card,group:(card.checkInOn===today?'today':card.checkInOn!<today?'earlier':'upcoming') as ProjectFollowUpGroup}));
 const order={today:0,earlier:1,upcoming:2};
 return rows.sort((a,b)=>order[a.group]-order[b.group]||
  (a.group==='earlier'?b.card.checkInOn!.localeCompare(a.card.checkInOn!):a.card.checkInOn!.localeCompare(b.card.checkInOn!))||
  Number(b.card.important===true)-Number(a.card.important===true)||a.card.title.localeCompare(b.card.title)||a.card.id.localeCompare(b.card.id));
}

export function sortProjectCards(cards: readonly ProjectCard[]): ProjectCard[] {
  return [...cards].sort((a, b) => Number(!!a.completed) - Number(!!b.completed)
    || Number(!a.dueDate) - Number(!b.dueDate)
    || a.dueDate.localeCompare(b.dueDate)
    || Number(b.important === true) - Number(a.important === true)
    || a.title.localeCompare(b.title));
}

/** Importance is explicitly authored, never inferred from an exam label or deadline.
 * Keep urgent calendar ordering; the flag breaks same-date ties only. */
export function importantProjectCards(cards:readonly ProjectCard[]):ProjectCard[]{
  const counts=new Map<string,number>();
  for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
  return sortProjectCards(cards.filter(card=>card.important===true&&!card.archived&&!card.completed&&counts.get(card.id)===1));
}

export function nextDatedProject(cards: readonly ProjectCard[], today: string, examOnly = false): ProjectCard | null {
  return sortProjectCards(cards).find(card => !card.archived && !card.completed && !!card.dueDate
    && card.dueDate >= today && (!examOnly || card.kind === 'exam')) ?? null;
}

export function formatProjectDate(date: string): string {
  if (!validProjectDate(date)) return date;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'));
}

/** Calendar-only labels for saved card dates, never an estimate of work done.
 * No relative state is shown when the profile calendar is unavailable. */
export type ProjectDeadlineState =
  | {kind:'none'|'review'|'calendar-unavailable'|'completed'}
  | {kind:'past'|'today'|'upcoming';days:number};
export function projectDeadlineState(card:Pick<ProjectCard,'dueDate'|'completed'>,today:string|null):ProjectDeadlineState{
  if(!card.dueDate)return {kind:'none'};
  if(!validProjectDate(card.dueDate))return {kind:'review'};
  if(card.completed)return {kind:'completed'};
  if(!today||!validProjectDate(today))return {kind:'calendar-unavailable'};
  const days=(Date.parse(card.dueDate+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  return {kind:days<0?'past':days===0?'today':'upcoming',days};
}

/** Explicit review categories for active cards. An undated card is not a
 * missed obligation; the user may intentionally keep it open-ended. */
export type ProjectDeadlineReview='attention'|'past'|'today'|'undated'|'soon';
export function projectDeadlineReviewCards(cards:readonly ProjectCard[],today:string|null,review:ProjectDeadlineReview):ProjectCard[]{
  if(!today||!validProjectDate(today))return [];
  const counts=new Map<string,number>();
  for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
  return sortProjectCards(cards.filter(card=>{
    if(card.archived||card.completed||counts.get(card.id)!==1)return false;
    const state=projectDeadlineState(card,today);
    switch(review){
      case 'attention':return ['past','today','none','review'].includes(state.kind);
      case 'past':return state.kind==='past';
      case 'today':return state.kind==='today';
      case 'undated':return state.kind==='none'||state.kind==='review';
      case 'soon':return state.kind==='today'||state.kind==='upcoming'&&state.days<=7;
      default:return false;
    }
  }));
}

/** A progress bar is only a count of explicitly saved reviews/checkmarks,
 * not a predicted exam score or percentage of the whole project. */
export function projectChecklistProgress(card:ProjectCard,today:string|null):{kind:'chapters'|'steps';count:number;total:number}|null{
  if(card.kind==='exam'&&card.chapters?.length)return {
    kind:'chapters',count:card.chapters.filter(chapter=>chapter.status==='reviewed').length,total:card.chapters.length
  };
  if(card.kind==='project'&&card.learningPath?.length&&today&&validProjectDate(today))return {
    kind:'steps',count:card.learningPath.filter(step=>step.completedOn&&validProjectDate(step.completedOn)&&step.completedOn<=today).length,total:card.learningPath.length
  };
  return null;
}

/** These sessions must be moved explicitly before saving a conflicting exam date. */
export function studySessionsAfterDeadline(card: ProjectCard | undefined, deadline: string): StudySession[] {
  if (!card || card.kind !== 'exam' || !validProjectDate(deadline) || card.dueDate === deadline) return [];
  return (card.studyPlan?.sessions ?? [])
    .filter(session => !session.complete && session.day > deadline)
    .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
}

export function checkProjectEdit(card: ProjectCard, input: ProjectInput): string | null {
  if(input.kind!=='project'&&(card.learningPath?.length||card.progress.some(p=>p.focusLog?.learningTarget)))return 'Keep this as a project to preserve its learning path.';
  if (input.kind !== 'exam' && (card.studyPlan?.sessions.length || card.chapters?.length)) {
    return 'This card has study history. Keep it as an exam card to keep that history visible.';
  }
  if (studySessionsAfterDeadline(card, input.dueDate).length) {
    return 'Move the listed sessions before saving the new exam date.';
  }
  return null;
}


/** Build an all-or-none deadline edit. No clock is guessed on a different day;
 * the caller must explicitly review the removal of existing clocks and alerts. */
export function reviewDeadlineMoves(card: ProjectCard, input: ProjectInput,
  dates: Readonly<Record<string,string>>, today: string): {card:ProjectCard} | {error:string} {
  const result=validateProject(input);
  if('error' in result)return result;
  const value=result.value;
  const conflicts=studySessionsAfterDeadline(card,value.dueDate);
  if(card.completed||card.kind!=='exam'||value.kind!=='exam'||!conflicts.length||!card.studyPlan)
    return {error:'This exam no longer has a deadline conflict to review.'};
  if(!validProjectDate(today)||value.dueDate<today)
    return {error:'Choose an exam date today or later to reschedule study.'};
  const ids=new Set(conflicts.map(session=>session.id));
  if(ids.size!==conflicts.length||Object.keys(dates).length!==ids.size||Object.keys(dates).some(id=>!ids.has(id)))
    return {error:'Choose a new date for every listed session, and only those sessions.'};
  for(const session of conflicts){
    const day=dates[session.id]?.trim();
    if(!day||!validProjectDate(day)||day<today||day>value.dueDate)
      return {error:'Choose today or a future date on or before the exam for every session.'};
  }
  const moved:ProjectCard={...card,studyPlan:{...card.studyPlan,sessions:card.studyPlan.sessions.map(session=>
    ids.has(session.id)?{...session,day:dates[session.id].trim(),plannedTime:null,reminderTime:null}:session)}};
  const blocker=checkProjectEdit(moved,value);
  return blocker?{error:blocker}:{card:{...moved,...value}};
}
