import { catchUpDays } from "./studyCatchUp";
import type { HomeTaskItem } from "../home/taskOrdering";
import { studyReminderDate, uniqueWallTimeDate } from '../notifications/studyReminders';
import {studySessionClock} from './studyWeek';
import type { ProjectCard } from './projects';

export type StudyBlock = { starts_at: string; ends_at: string };
export type NamedStudyBlock = StudyBlock & { id: string; title: string; domain?:'study'|'food'|'rest'|'hydration'|'personal'|'medication'|'prayer' };

export function activeStudyBlocks(cards: readonly ProjectCard[], now: Date, timeZone: string): NamedStudyBlock[] {
  const from = now.getTime();
  const horizon = from + 8 * 24 * 3_600_000;
  if (!Number.isFinite(from)) return [];
  return cards.flatMap(card => card.kind === 'exam' && !card.completed
    ? (card.studyPlan?.sessions ?? []).flatMap(session => {
      const clock=studySessionClock(session);
      if (session.complete || !clock || !Number.isInteger(session.minutes) ||
          session.minutes < 1 || session.minutes > 240) return [];
      const start = (session.plannedTime?uniqueWallTimeDate:studyReminderDate)(session.day,clock,timeZone);
      if (!start) return [];
      const end = new Date(start.getTime() + session.minutes * 60_000);
      return end.getTime() > from && start.getTime() < horizon
        ? [{id: `study:${card.id}:${session.id}`, title: card.title, starts_at: start.toISOString(), ends_at: end.toISOString()}] : [];
    })
    : []);
}

export type ChatTaskMoveRequest = { title: string; day?: string; time?: string };
export type ChatTaskMoveDraft = { task: HomeTaskItem; initialDay?: string; initialTime?: string };

export function parseTaskMoveRequest(message: string): ChatTaskMoveRequest | null {
  const command = /^(?:please )?(?:move|reschedule)\s+(.+?)\s*[.!?]?$/i.exec(message.trim());
  if (!command) return null;
  const rest=command[1];
  const suffix = /^(.*?)\s+to\s+(today|tomorrow|\d{4}-\d{2}-\d{2})(?:\s+at\s+((?:[01]\d|2[0-3]):[0-5]\d))?$/i.exec(rest);
  const title = (suffix?.[1] ?? rest).trim().replace(/^["“](.*)["”]$/,'$1');
  if (!title || title.length>120) return null;
  return {title,...(suffix ? {day:suffix[2].toLowerCase(),time:suffix[3]} : {})};
}

export function matchMovableTasks(
  tasks: readonly HomeTaskItem[], request: ChatTaskMoveRequest, today: string,
): ChatTaskMoveDraft[] {
  const days=catchUpDays(today);
  const dates=new Set(days);
  const normal=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();
  const day=request.day==='today'?today:request.day==='tomorrow'?days[1]:request.day;
  return tasks.filter(task=>task.kind==='one_off' && task.status==='pending' &&
      dates.has(task.occurrence_date) && normal(task.title)===normal(request.title))
    .map(task=>({task,initialDay:day,initialTime:request.time}));
}
