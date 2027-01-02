import { validProjectDate, type ProjectCard } from './projects';
import type {ChapterStudyMethod} from './revisionPlan';

import { studyReminderDate, uniqueWallTimeDate } from '../notifications/studyReminders';

export interface StudySession {
  id: string;
  day: string;
  minutes: number;
  topic: string;
  chapterId?: string;
  complete: boolean;
  onAgenda?: boolean;
  completedOn?: string;
  plannedTime?: string | null;
  reminderTime?: string | null;
  /** Snapshot of the user-selected method when this chapter block was planned. */
  studyMethod?:ChapterStudyMethod;
}
/** Old saved reminder-only sessions retain their chosen clock; a quiet slot never creates an alarm. */
export function studySessionClock(session: Pick<StudySession,'plannedTime'|'reminderTime'>): string | null {
  return session.plannedTime ?? session.reminderTime ?? null;
}
export function studyClockNeedsReview(session:StudySession,timeZone:string):boolean{
  const clock=studySessionClock(session);
  return !session.complete&&!!clock&&Boolean(
    (session.plannedTime&&session.reminderTime&&session.plannedTime!==session.reminderTime) ||
    !(session.plannedTime?uniqueWallTimeDate:studyReminderDate)(session.day,clock,timeZone)
  );
}
export function unresolvedStudySessions(cards:readonly ProjectCard[],today:string,timeZone:string){
  if(!validProjectDate(today))return [];
  const base=Date.parse(today+'T00:00:00Z'),limit=new Date(base+8*86400000).toISOString().slice(0,10);
  return cards.flatMap(card=>card.kind==='exam'&&!card.completed?(card.studyPlan?.sessions??[]).filter(session=>
    session.day>=today&&session.day<=limit&&studyClockNeedsReview(session,timeZone)).map(session=>({cardId:card.id,sessionId:session.id,title:session.topic||card.title})) : []);
}
export interface StudyPlan {
  targetMinutes: number;
  sessions: StudySession[];
}

export function studyWeekBounds(day: string): { start: string; end: string } | null {
  if (!validProjectDate(day)) return null;
  const date = new Date(day + 'T00:00:00Z');
  const weekday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - weekday);
  const start = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 6);
  return { start, end: date.toISOString().slice(0, 10) };
}

export function studyMinutes(value: string, max: number): number | null {
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const minutes = Number(normalized);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= max ? minutes : null;
}

export function validateStudySession(
  day: string, duration: string, today: string, deadline: string,
): { minutes: number } | { error: string } {
  if (!validProjectDate(day)) return { error: 'Enter a real date as YYYY-MM-DD.' };
  if (day < today) return { error: 'Pick today or a future day.' };
  if (deadline && day > deadline) return { error: 'Pick a day on or before the exam date.' };
  const minutes = studyMinutes(duration, 240);
  if (minutes === null) return { error: 'Enter between 1 and 240 minutes.' };
  return { minutes };
}

export function studyWeekSummary(plan: StudyPlan, today: string) {
  const bounds = studyWeekBounds(today);
  const thisWeek = bounds
    ? plan.sessions.filter(item => item.day >= bounds.start && item.day <= bounds.end)
    : [];
  const done = bounds ? plan.sessions.filter(item => {
    const creditedDay = item.completedOn ?? item.day;
    return item.complete && creditedDay >= bounds.start && creditedDay <= today;
  }).reduce((sum, item) => sum + item.minutes, 0) : 0;
  const planned = thisWeek.filter(item => !item.complete && item.day >= today).reduce((sum, item) => sum + item.minutes, 0);
  return { bounds, done, planned, remaining: Math.max(0, plan.targetMinutes - done) };
}

export type StudySessionRef = { cardId: string; sessionId: string };
export type StudySessionFields = { day: string; minutes: number; topic: string; onAgenda: boolean; plannedTime?: string | null; reminderTime?: string | null };
export type StudySessionChange =
  | { kind: 'complete'; complete: boolean }
  | { kind: 'edit'; fields: StudySessionFields }
  | { kind: 'reminder'; fields: { plannedTime:string|null; reminderTime:string|null } }
  | { kind: 'remove' };

export function updateStudySession(
  cards: ProjectCard[], ref: StudySessionRef, change: StudySessionChange, today: string, timeZone = 'UTC',
): ProjectCard[] {
  const card = cards.find(item => item.id === ref.cardId);
  if (!card?.studyPlan || card.completed || card.kind !== 'exam') return cards;
  const plan = card.studyPlan;
  const item = plan.sessions.find(session => session.id === ref.sessionId);
  if (!item) return cards;

  let sessions: StudySession[];
  if (change.kind === 'remove') {
    if (item.complete) return cards;
    sessions = plan.sessions.filter(session => session.id !== ref.sessionId);
  } else if (change.kind === 'complete') {
    if (item.complete === change.complete || (change.complete && item.day > today)) return cards;
    sessions = plan.sessions.map(session => session.id === ref.sessionId ? { ...session, complete: change.complete, completedOn: change.complete ? today : undefined } : session);
  } else {
    if (item.complete) return cards;
    const fields = change.kind==='reminder'?{day:item.day,minutes:item.minutes,topic:item.topic,plannedTime:change.fields.plannedTime,reminderTime:change.fields.reminderTime}:change.fields;
    if (item.chapterId && fields.topic !== item.topic) return cards;
    if ('error' in validateStudySession(fields.day, String(fields.minutes), today, card.dueDate)) return cards;
    const next = {...item, ...fields};
    if(next.plannedTime && !uniqueWallTimeDate(next.day,next.plannedTime,timeZone))return cards;
    if(next.reminderTime && (!studyReminderDate(next.day,next.reminderTime,timeZone) ||
      (next.plannedTime && next.reminderTime!==next.plannedTime)))return cards;
    sessions = plan.sessions.map(session => session.id === ref.sessionId ? { ...session, ...fields } : session);
  }
  return cards.map(entry => entry.id === ref.cardId ? { ...entry, studyPlan: { ...plan, sessions } } : entry);
}

export function studyAgendaItems(cards: ProjectCard[], today: string) {
  return cards.flatMap(card => {
    if (card.kind !== 'exam' || card.completed || !card.studyPlan) return [];
    return card.studyPlan.sessions
      .filter(session => session.onAgenda === true && (!session.complete || (session.completedOn ?? session.day) === today))
      .map(session => ({
        cardId: card.id, sessionId: session.id, session, title: card.title, deadline: card.dueDate,
        group: session.complete || session.day === today ? 'today' as const : session.day < today ? 'overdue' as const : 'upcoming' as const,
      }));
  }).sort((a, b) => a.session.day.localeCompare(b.session.day) || a.title.localeCompare(b.title) ||
    a.sessionId.localeCompare(b.sessionId));
}

export function studyProgressForChat(cards: ProjectCard[], today: string) {
  return cards.filter(card => card.kind === 'exam' && !card.completed && !!card.studyPlan)
    .map(card => ({ title: card.title, ...studyWeekSummary(card.studyPlan!, today) }))
    .slice(0, 3);
}

export function nextStudyForChat(cards: ProjectCard[], today: string) {
  const sessions = cards.filter(card => card.kind === 'exam' && !card.completed)
    .flatMap(card => (card.studyPlan?.sessions ?? []).filter(session => !session.complete)
      .map(session => ({ title: card.title, session })));
  const next = sessions.filter(({session}) => session.day >= today).sort((a,b) =>
    a.session.day.localeCompare(b.session.day) || (studySessionClock(a.session)??'99:99').localeCompare(studySessionClock(b.session)??'99:99') || a.title.localeCompare(b.title))[0] ?? null;
  return { next, missed: sessions.filter(({session}) => session.day < today).length };
}

/** A presentation-only projection of the real linked study rows. Today's
 * pending work leads; saved active focus takes priority, followed by valid
 * wall clocks and then untimed blocks. Missed/future/completed rows remain
 * available, but are not presented as the next study action. */
export function studyAgendaPresentation(cards:ProjectCard[],today:string,zone:string){
  const rows=studyAgendaItems(cards,today);
  const active=cards.find(card=>card.focusSession?.studyTarget);
  const isActive=(row:typeof rows[number])=>row.cardId===active?.id&&row.sessionId===active?.focusSession?.studyTarget?.id;
  const pending=rows.filter(row=>row.group==='today'&&!row.session.complete).sort((a,b)=>
    Number(isActive(b))-Number(isActive(a))||
    Number(studyClockNeedsReview(a.session,zone))-Number(studyClockNeedsReview(b.session,zone))||
    (studySessionClock(a.session)??'99:99').localeCompare(studySessionClock(b.session)??'99:99')||
    a.title.localeCompare(b.title)||a.cardId.localeCompare(b.cardId)||a.sessionId.localeCompare(b.sessionId));
  const completed=rows.filter(row=>row.group==='today'&&row.session.complete);
  const priority=pending.find(row=>!studyClockNeedsReview(row.session,zone))??null;
  return {pending,completed,priority,missed:rows.filter(row=>row.group==='overdue'),upcoming:rows.filter(row=>row.group==='upcoming'),
    pendingMinutes:pending.reduce((sum,row)=>sum+row.session.minutes,0),doneMinutes:completed.reduce((sum,row)=>sum+row.session.minutes,0)};
}

/** Read-only study search: one query can combine words from the exam,
 * chapter/topic and exact scheduled date. It never changes study identity,
 * clock or earned progress. */
export function matchesStudyAgendaQuery(row:ReturnType<typeof studyAgendaItems>[number],query:string){
  const normalize=(value:string)=>value.normalize('NFKC').toLocaleLowerCase().trim();
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const haystack=normalize([row.title,row.session.topic??'',row.session.day].join(' '));
  return terms.every(term=>haystack.includes(term));
}
