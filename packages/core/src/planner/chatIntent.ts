import {validReminderTime} from '../notifications/studyReminders';
import type {StudySlotWindow} from './studySlots';
import { parseTaskMoveRequest, type ChatTaskMoveRequest } from './taskMove';
import type { CheckInStage } from './dayCheckIn';
import { draftMemoryFromChat, type MemoryDraft, type MemoryScope } from './memory';

export type PlannerChatIntent =
  | { kind: 'draft'; title: string; durationMinutes: number | null }
  | { kind: 'free_time'; minutes: number; preference: 'ask' | 'work' | 'rest' }
  | { kind: 'rest' }
  | { kind: 'recall_memory'; scope: MemoryScope|'all' }
  | { kind: 'draft_memory'; draft: MemoryDraft }
  | { kind: 'next_deadline'; examOnly: boolean }
  | { kind: 'study_progress' }
  | { kind: 'study_next' }
  | { kind: 'revision_due' }
  | { kind: 'study_catch_up' }
  | { kind:'day_window'; start:string;end:string }
  | { kind:'study_slots'; window?:StudySlotWindow }
  | { kind: 'move_task'; request: ChatTaskMoveRequest }
  | { kind: 'day_check_in'; stage: CheckInStage }
  | { kind: 'file_clue'; project: string }
  | { kind:'file_folder_review' }
  | { kind: 'clarify' };

export function interpretPlannerMessage(text: string): PlannerChatIntent {
  const message = text.trim().replace(/\s+/g, ' ');
  const draft = draftMemoryFromChat(text);
  if (draft) return {kind:'draft_memory',draft};
  if (/^what do you remember about me[.?!]?$/i.test(message)) return {kind:'recall_memory',scope:'all'};
  const update = message.replace(/[.!?]+$/, '');
  if (/^(?:i might|i may|maybe i'll|maybe i’ll) leave (?:(?:uni(?:versity)?|class|work) )?early(?: today)?$/i.test(update)) {
    return {kind:'day_check_in',stage:'tentative'};
  }
  // A clear travel status can lead into a second sentence about time or energy.
  // Keep the check-in advisory: don't infer that stated free time is after travel/rest.
  const leavingClause = update.split(/[.!?]\s+/, 1)[0];
  const leavingNow = /^(?:(?:i am|i'm|i’m) )?leaving(?: (?:uni(?:versity)?|class|work))?(?: early)?(?: (?:right )?now)?$/i;
  const justLeft = /^i (?:just left|left) (?:uni(?:versity)?|class|work)(?: early)?(?: (?:just )?now)?$/i;
  const headingHome = /^i(?: am|'m|’m) (?:heading|on my way) home(?: (?:right )?now)?$/i;
  if ([leavingNow, justLeft].some(pattern =>
    pattern.test(leavingClause) ||
    (headingHome.test(leavingClause.split(/,? and /i)[1] ?? '') &&
      pattern.test(leavingClause.split(/,? and /i)[0]))
  ) || headingHome.test(leavingClause)) {
    return {kind:'day_check_in',stage:'leaving'};
  }
  if (/^(?:(?:i am|i'm|i’m) )?(?:home now|just got home|got home early)$/i.test(update)) {
    return {kind:'day_check_in',stage:'home'};
  }
  if (/^(?:help me catch up(?: on (?:my )?(?:study|studying|missed study sessions))?|catch up on (?:my )?study|reschedule (?:my )?missed study(?: sessions)?|i(?: am|'m|’m) behind on (?:my )?(?:study|studying))[.!?]?$/i.test(message)) {
    return {kind:'study_catch_up'};
  }
  // A clock request opens a review, never silently enables reminders or
  // invents AM/PM. A single explicit tomorrow window is supported;
  // mixed dates or vague multi-day requests never create a draft.
  if (/^(?:please )?(?:plan (?:my )?(?:quiet )?study(?: time)?|find (?:me )?time to study|schedule (?:my )?study)(?: today)?[.!?]?$/i.test(message))
    return {kind:'study_slots'};
  const tomorrowWindow=/^(?:please )?(?:plan (?:my )?(?:quiet )?study(?: time)?|find (?:me )?time to study|schedule (?:my )?study) tomorrow from (\d{2}:\d{2}) to (\d{2}:\d{2})[.!?]?$/i.exec(message);
  if(tomorrowWindow&&validReminderTime(tomorrowWindow[1])&&validReminderTime(tomorrowWindow[2]))return {kind:'study_slots',window:{start:tomorrowWindow[1],end:tomorrowWindow[2],dayOffset:1}};
  const studyWindow=/^(?:please )?(?:plan (?:my )?(?:quiet )?study(?: time)?|find (?:me )?time to study|schedule (?:my )?study)(?: today)? from (\d{2}:\d{2}) to (\d{2}:\d{2})(?: today)?[.!?]?$/i.exec(message);
  if(studyWindow && validReminderTime(studyWindow[1]) && validReminderTime(studyWindow[2]))return {kind:'study_slots',window:{start:studyWindow[1],end:studyWindow[2]}};
  const dayWindow=/^(?:please )?(?:plan (?:my )?(?:day|tasks|agenda|free time)|find (?:me )?time for my tasks)(?: today)? from (\d{2}:\d{2}) to (\d{2}:\d{2})(?: today)?[.!?]?$/i.exec(message);
  if(dayWindow&&validReminderTime(dayWindow[1])&&validReminderTime(dayWindow[2]))return {kind:'day_window',start:dayWindow[1],end:dayWindow[2]};
  const move = parseTaskMoveRequest(message);
  if (move) return {kind:'move_task',request:move};
  if(/^(?:please )?(?:check (?:my )?project files|review (?:my )?folder evidence|check (?:my )?work in a folder|review project files)[.!?]?$/i.test(message))return {kind:'file_folder_review'};
  const fileClue = /^(?:show (?:me )?(?:the )?)?file clue for\s+(.+?)\??$/i.exec(message);
  if (fileClue && fileClue[1].trim()) return {kind:'file_clue', project:fileClue[1].trim()};
  const recall = /^what do you remember about (?:my )?(study|routine|rest)[.?!]?$/i.exec(message);
  if (recall) return { kind: 'recall_memory', scope: recall[1].toLowerCase() as MemoryScope };
  if (/^(?:study progress|(?:show|tell) me (?:about )?my study progress|how much (?:did i study|have i studied)(?: this week)?)[.?!]?$/i.test(message)) {
    return { kind: 'study_progress' };
  }
  if (/^(?:what (?:should|can|do) i (?:need to )?revise(?: today| next)?|(?:show|tell) me (?:my )?(?:due revision|due flashcards|revision cards)|(?:do i have|any) (?:any )?(?:revision|flashcards|cards) due(?: today)?|revision due|due flashcards|what(?: is|'s|’s) due for revision)[.?!]?$/i.test(message)) {
    return {kind:'revision_due'};
  }
  if (/^(?:what (?:should|can) i study next|what(?: is|'s|’s) my next study session|next study session)[.?!]?$/i.test(message)) {
    return { kind: 'study_next' };
  }
  const dateQuery = /^(?:when is|what(?: is|'s|’s)) my next (exam|deadline)[.?!]?$/i.exec(message);
  if (dateQuery) return { kind: 'next_deadline', examOnly: dateQuery[1].toLowerCase() === 'exam' };
  if (/^(?:i (?:need|want) (?:a break|to rest)|rest|take a break)[.!?]?$/i.test(message)) {
    return { kind: 'rest' };
  }
  const free = /^(?:(?:i have|i've got)\s+(\d{1,3})\s*(?:min(?:ute)?s?)\s+(?:free|to spare)|(?:i'm|i am) free for\s+(\d{1,3})\s*(?:min(?:ute)?s?))\b(.*)$/i.exec(message);
  const work = /^(?:(?:what (?:can|should) i do in|suggest a task for|i want to work for)\s+(\d{1,3})\s*(?:min(?:ute)?s?))[.!?]?$/i.exec(message);
  if (work) {
    const minutes = Number(work[1]);
    return minutes >= 1 && minutes <= 240 ? { kind: 'free_time', minutes, preference: 'work' } : { kind: 'clarify' };
  }
  if (free) {
    const minutes = Number(free[1] ?? free[2]);
    if (minutes < 1 || minutes > 240) return { kind: 'clarify' };
    const aside = free[3].trim().replace(/^[,.;!?]\s*/, '').replace(/[.!?]$/, '');
    if (!aside) return { kind: 'free_time', minutes, preference: 'ask' };
    if (/^(?:(?:but|and) )?i (?:need|want) (?:a break|to rest)$/i.test(aside)) {
      return { kind: 'free_time', minutes, preference: 'rest' };
    }
    if (/^(?:(?:but|and) )?(?:i want to work|what (?:can|should) i do|suggest a task)$/i.test(aside)) {
      return { kind: 'free_time', minutes, preference: 'work' };
    }
    // Being tired or hesitant is context, not a directive to schedule work or a break.
    return { kind: 'free_time', minutes, preference: 'ask' };
  }
  const requested = /^(?:add(?: a)? task\s*[:\-]\s*|add\s*:\s*|i need to\s+|i have to\s+)(.+)$/i.exec(message)?.[1];
  if (!requested || /\b(?:and (?:i )?(?:need|have|want) to|also i)\b/i.test(requested)) {
    return { kind: 'clarify' };
  }
  // Do not silently flatten deadlines, reminders, or recurring requests into a today-only task.
  if (/\b(?:tomorrow|every (?:day|week|month)|(?:next|this) (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|remind me|by \d|at \d|on \d|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2})\b/i.test(requested)) {
    return { kind: 'clarify' };
  }
  const estimated = /^(.+?) for\s+(\d{1,4})\s*(?:min(?:ute)?s?)[.!]?$/i.exec(requested);
  const durationMinutes = estimated ? Number(estimated[2]) : null;
  const title = (estimated?.[1] ?? requested).trim().replace(/[.!]+$/,'').trim();
  if (!title || title.length > 120 || (durationMinutes !== null && (durationMinutes < 1 || durationMinutes > 1440))) {
    return { kind: 'clarify' };
  }
  return { kind: 'draft', title, durationMinutes };
}
