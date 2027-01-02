import { catchUpDays } from "./studyCatchUp";
import type { HomeTaskItem } from "../home/taskOrdering";
import { studyReminderDate, uniqueWallTimeDate } from '../notifications/studyReminders';
import {studySessionClock} from './studyWeek';
import {validProjectDate,type ProjectCard} from './projects';
import {exactChatTaskReferenceName,separateChatTaskTitle,reviewedChatTaskTitle} from './chatTaskTitle';
import {CHAT_WEEKDAY_SOURCE,CHAT_CLOCK_SOURCE,normalizeChatClock,resolveChatTaskDay,containsUnresolvedChatSchedule,CHAT_NAMED_DATE_SOURCE,normalizeChatNamedDate} from './chatTimeWords';

export type StudyBlock = { starts_at: string; ends_at: string };
export type NamedStudyBlock = StudyBlock & { id: string; title: string; domain?:'study'|'food'|'rest'|'hydration'|'personal'|'medication'|'prayer' };

export function activeStudyBlocks(cards: readonly ProjectCard[], now: Date, timeZone: string): NamedStudyBlock[] {
  const from = now.getTime();
  const horizon = from + 8 * 24 * 3_600_000;
  if (!Number.isFinite(from)) return [];
  return cards.flatMap(card => card.kind === 'exam' && !card.archived && !card.completed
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

export type ChatTaskMoveRequest = { title: string; day?: string; time?: string; editTitle?:string; reviewKind?:'edit'|'archive' };
export type ChatTaskMoveDraft = { task: HomeTaskItem; initialDay?: string; initialTime?: string };

export function parseTaskMoveRequest(message: string): ChatTaskMoveRequest | null {
  const command = /^(?:please )?(?:move|reschedule)\s+(.+?)\s*[.!?]?$/i.exec(message.trim());
  if (!command) return null;
  if(/[;|\r\n]/.test(message))return null;
  const original=command[1],named=separateChatTaskTitle(original);if(!named)return null;
  const rest=named.body;
  const suffix = new RegExp('^(.*?)\\s+to\\s+(today|tomorrow|\\d{4}-\\d{2}-\\d{2}|'+CHAT_WEEKDAY_SOURCE+'|'+CHAT_NAMED_DATE_SOURCE+')(?:\\s+at\\s+('+CHAT_CLOCK_SOURCE+'))?$','i').exec(rest);
  // If the person specified a temporal target but it is not an exact
  // supported one, ask rather than searching for that whole phrase as a title.
  if(!suffix&&/\bto\s+/i.test(rest)){
    const afterTo=rest.slice(rest.toLowerCase().lastIndexOf(' to ')+4);
    if(containsUnresolvedChatSchedule(afterTo)||/^(?:\d|noon\b|midnight\b|midday\b|dawn\b|evening\b|morning\b)/i.test(afterTo))return null;
  }
  const candidate=(suffix?.[1]??rest).trim();
  const title=named.literal!==null?reviewedChatTaskTitle(candidate,named.literal,true):exactChatTaskReferenceName(candidate);
  if(!title)return null;
  if(!suffix)return {title};
  const rawDay=suffix[2].toLowerCase(),day=normalizeChatNamedDate(rawDay)??rawDay,time=suffix[3]?normalizeChatClock(suffix[3]):undefined;
  if(day===rawDay&&!/^(?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})$/.test(day)||suffix[3]&&!time||/^\d{4}-/.test(day)&&!validProjectDate(day))return null;
  return {title,day,...(time?{time}:{})};
}

/** Specific one-off task changes share the exact saved source lookup and
 * reviewed editor. Never treat generic statements or bulk deletion as an
 * instruction to alter a task. Quote a name containing date/command words. */
export function parseOneOffTaskEditRequest(message:string):ChatTaskMoveRequest|'clarify'|null{
 const cmd=/^(?:please\s+)?(edit|rename|archive|delete|remove)\s+(?:my\s+)?task\b\s*:?\s*(.*)$/i.exec(message.trim());
 if(!cmd)return null;
 const verb=cmd[1].toLowerCase(),body=cmd[2].trim();
 if(!body||/[;\r\n|]/.test(body))return 'clarify';
 const name=(raw:string):string|null=>{
  const value=exactChatTaskReferenceName(raw);
  return value&&!/^(?:it|that|this|them|everything|all(?: tasks)?|my tasks)$/i.test(value)?value:null;
 };
 if(verb==='rename'){
  const named=separateChatTaskTitle(body);if(!named)return 'clarify';
  const quoted=named.literal!==null;
  const tail=quoted?/^\s+to\s+(.+)$/i.exec(body.slice(named.span)):null;
  const split=quoted?(tail?[body,body.slice(0,named.span),tail[1]]:null):/^(.+?)\s+to\s+(.+)$/i.exec(body);
  if(!split)return 'clarify';
  const destination=separateChatTaskTitle(split[2].trim());
  if(!destination||!quoted&&destination.literal===null&&/\sto\s/i.test(split[2]))return 'clarify';
  const title=name(split[1]),editTitle=name(split[2]);
  if(!title||!editTitle||title===editTitle)return 'clarify';
  return {title,editTitle,reviewKind:'edit'};
 }
 const title=name(body);
 if(!title)return 'clarify';
 return {title,reviewKind:verb==='edit'?'edit':'archive'};
}

/** Resolve the move date separately so the UI can distinguish an invalid
 * or out-of-range destination from a missing exact source task. */
export function reviewedChatMoveDay(request:ChatTaskMoveRequest,today:string):string|null|undefined{
 if(!request.day)return undefined;
 const value=request.day.toLowerCase(),date=resolveChatTaskDay(value==='today'||value==='tomorrow'?value:'on '+value,today);
 return date&&catchUpDays(today).includes(date)?date:null;
}

export function matchMovableTasks(
  tasks: readonly HomeTaskItem[], request: ChatTaskMoveRequest, today: string,
): ChatTaskMoveDraft[] {
  const days=catchUpDays(today);
  const dates=new Set(days);
  const normal=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();
  const day=reviewedChatMoveDay(request,today);if(day===null)return [];
  return tasks.filter(task=>task.kind==='one_off' && task.status==='pending' &&
      dates.has(task.occurrence_date) && normal(task.title)===normal(request.title))
    .map(task=>({task,initialDay:day,initialTime:request.time}));
}
