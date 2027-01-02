import {isExplicitRestNow} from './chatRestIntent';
import {parseChatStudyWindows,parseChatAgendaWindows,type ChatStudyWindowDraft} from './chatStudyWindows';
import {CHAT_CLOCK_SOURCE,CHAT_DURATION_SOURCE,normalizeChatDuration,normalizeChatClockRange,splitChatDuration,containsUnresolvedChatSchedule} from './chatTimeWords';
import type {StudySlotWindow} from './studySlots';
import { parseTaskMoveRequest, parseOneOffTaskEditRequest, type ChatTaskMoveRequest } from './taskMove';
import {parseCheckInFollowUp, type CheckInStage, type CheckInValues} from './dayCheckIn';
import type {ReportedDeparturePlace} from './protectedTime';
import { draftMemoryFromChat, draftMemoryBatchFromChat, type MemoryDraft, type MemoryScope } from './memory';

export type PlannerChatIntent =
  | { kind: 'draft'; title: string; durationMinutes: number | null }
  | { kind: 'free_time'; minutes: number; preference: 'ask' | 'work' | 'rest' }
  | { kind: 'rest' }
  | { kind: 'recall_memory'; scope: MemoryScope|'all' }
  | { kind: 'draft_memory'; draft: MemoryDraft }
  | { kind:'draft_memory_batch';drafts:MemoryDraft[] }
  | { kind:'clarify_memory' }
  | { kind: 'next_deadline'; examOnly: boolean }
  | { kind: 'study_progress' }
  | { kind: 'study_next' }
  | { kind: 'revision_due' }
  | { kind: 'revision_week' }
  | { kind: 'revision_missed' }
  | { kind: 'study_catch_up' }
  | { kind:'day_window'; start:string;end:string }
  | { kind:'study_slots'; window?:StudySlotWindow; dateText?:string }
  | { kind:'study_delay'; window?:StudySlotWindow }
  | { kind:'study_slots_batch'; drafts:ChatStudyWindowDraft[] }
  | { kind:'agenda_batch_windows'; drafts:ChatStudyWindowDraft[]|null }
  | { kind: 'move_task'; request: ChatTaskMoveRequest }
  | { kind: 'day_check_in'; stage: CheckInStage; place?:ReportedDeparturePlace; estimates?: Partial<CheckInValues> }
  | { kind: 'file_clue'; project: string }
  | { kind:'file_folder_review' }
  | { kind: 'clarify'; reason?:'window_clock'|'move_clock'|'free_window'|'task_edit' };

type AvailabilityIntent=Extract<PlannerChatIntent,{kind:'free_time'|'clarify'}>;
const clarifyFree=():AvailabilityIntent=>({kind:'clarify',reason:'free_window'});

/** A free window is advisory and starts now only if the user explicitly
 * describes current availability. Never flatten future, conditional, or
 * competing commitments into a present work/rest choice. */
function parseFreeWindow(text:string):AvailabilityIntent|null{
 const message=text.trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
 const duration='('+CHAT_DURATION_SOURCE+')';
 const free=new RegExp("^(?:(?:i have|i've got)\\s+"+duration+"\\s+(?:free|to spare)|(?:i'm|im|i am) free for\\s+"+duration+")\\b(.*)$",'i').exec(message);
 const work=new RegExp("^(?:what (?:can|should) i do (?:in|with)|suggest a task for|i want to work for)\\s+"+duration+"[.!?]?$",'i').exec(message);
 if(work){const minutes=normalizeChatDuration(work[1]);return minutes!==null&&minutes<=240?{kind:'free_time',minutes,preference:'work'}:clarifyFree();}
 if(!free){
   // Even unsupported estimates attached to explicit availability should
   // request a precise duration instead of being treated as an ordinary draft.
   return /^(?:(?:i'm|im|i am) free for\b|(?:i have|i've got)\s+(?:\d|about\b|around\b|roughly\b|half\b|an\b|one\b).{0,65}\b(?:free|to spare)\b|(?:what (?:can|should) i do (?:in|with)|suggest a task for|i want to work for)\s+(?:\d|about\b|around\b|half\b|an\b|one\b))/i.test(message)?clarifyFree():null;
 }
 const minutes=normalizeChatDuration(free[1]??free[2]);
 if(minutes===null||minutes>240)return clarifyFree();
 const aside=free[3].trim().replace(/^[,.;!?]\s*/,'').replace(/[.!?]+$/,'').replace(/^(?:right )?now(?:\s*[,.;!?]\s*|\s+|$)/i,'');
 if(!aside)return {kind:'free_time',minutes,preference:'ask'};
 if(isExplicitRestNow(aside.replace(/^(?:but|and) /i,'')))return {kind:'free_time',minutes,preference:'rest'};
 if(/^(?:(?:but|and) )?(?:i want to work|what (?:can|should) i do|suggest a task)$/i.test(aside))return {kind:'free_time',minutes,preference:'work'};
 if(/^(?:(?:but|and) )?(?:i am|i'm|im|i feel) (?:really |so |very |a bit |a little |too )?(?:tired|exhausted|sleepy|drained|burnt out|lazy|unsure)(?: today| right now)?$/i.test(aside)||
    /^(?:(?:but|and) )?i (?:don't know what to do|do not know what to do)$/i.test(aside))return {kind:'free_time',minutes,preference:'ask'};
 return clarifyFree();
}

/** A current report may be followed by authored estimates in the same
 * message. They are merely editable review inputs. Only an entire, explicitly
 * labeled suffix is accepted; a generic free window is NOT an estimate of
 * later time after travel and rest. */
function parseDepartureReport(message:string,location:string):Extract<PlannerChatIntent,{kind:'day_check_in'}>|null {
 const text=message.replace(/[’‘]/g,"'").replace(/\brn\b/gi,'right now');
 const tentative=new RegExp("^(?:i might|i may|maybe i'll) leave (?:("+location+") )?early(?: today)?$",'i');
 const tentativeMatch=tentative.exec(text);
 if(tentativeMatch)return {kind:'day_check_in',stage:'tentative',...(tentativeMatch[1]?{place:tentativeMatch[1].toLowerCase() as ReportedDeparturePlace}:{})};
 const leavingNow=new RegExp("^(?:(?:i am|i'm|im) )?leaving(?: ("+location+"))?(?: early)?(?: (?:right )?now)?$",'i');
 const justLeft=new RegExp("^i (?:just left|left|just got out of|got out of) ("+location+")(?: early)?(?: (?:just |right )?now)?$",'i');
 const headingHome=/^i(?: am|'m|m) (?:heading|on my way) home(?: (?:right )?now)?$/i;
 const homeNow=new RegExp("^(?:(?:(?:i am|i'm|im) )?home (?:right )?now|(?:i )?(?:just got home|got home early|(?:just )?got home from "+location+")(?: (?:right )?now)?)$",'i');
 const pieces=text.split(/[.!?;]\s+/);
 const first=pieces.shift()??'';
 const suffix=pieces.join('; ');
 // A second clause explicitly dating the report is not a current status.
 if(/^(?:yesterday|tomorrow|last (?:night|week)|next (?:week|month))$/i.test(suffix))return null;
 function placeFor(status:string):ReportedDeparturePlace|undefined {
  return (leavingNow.exec(status)?.[1]??justLeft.exec(status)?.[1])?.toLowerCase() as ReportedDeparturePlace|undefined;
 }
 function result(stage:'leaving'|'home',estimatesText:string,place?:ReportedDeparturePlace):Extract<PlannerChatIntent,{kind:'day_check_in'}>{
  const scoped=place?{place}:{};
  const parsed=parseCheckInFollowUp(estimatesText,stage);
  if(parsed?.kind==='values'){
   // The initial report is outside the already-labeled review. Require an
   // explicit after-rest window, otherwise don't assume when "free" means.
   if(parsed.values.window!==undefined&&!/\b(?:free(?: time)? after rest|work window)\b/i.test(estimatesText))return {kind:'day_check_in',stage,...scoped};
   return {kind:'day_check_in',stage,...scoped,estimates:parsed.values};
  }
  return {kind:'day_check_in',stage,...scoped};
 }
 if(homeNow.test(first))return result('home',suffix);
 if(leavingNow.test(first)||justLeft.test(first)||headingHome.test(first))return result('leaving',suffix,placeFor(first));
 const comma=/^([^,]+),\s*(.+)$/.exec(first);
 if(comma&&(leavingNow.test(comma[1])||justLeft.test(comma[1])||headingHome.test(comma[1])||homeNow.test(comma[1]))){
  const stage=homeNow.test(comma[1])?'home':'leaving';
  const rest=comma[2];
  if(stage==='leaving'&&headingHome.test(rest))return result(stage,suffix,placeFor(comma[1]));
  const full=[rest,suffix].filter(Boolean).join('; ');
  const parsed=parseCheckInFollowUp(full,stage);
  if(parsed?.kind==='values'||parsed?.kind==='clarify'&&/\b(?:travel|rest|minutes? to get home|free time)\b/i.test(full))return result(stage,full,placeFor(comma[1]));
  // Preserve the existing advisory recognition for explicit current free
  // time, but never treat it as after-rest availability.
  if(stage==='leaving'&&parseFreeWindow(rest)?.kind==='free_time')return result(stage,'',placeFor(comma[1]));
  return null;
 }
 const linked=first.split(/,? and /i);
 if(linked.length===2&&(leavingNow.test(linked[0])||justLeft.test(linked[0]))&&headingHome.test(linked[1]))return result('leaving',suffix,placeFor(linked[0]));
 return null;
}

export function interpretPlannerMessage(text: string): PlannerChatIntent {
  const message = text.trim().replace(/\s+/g, ' ');
  const batch=draftMemoryBatchFromChat(text);
  if(batch)return 'drafts' in batch?{kind:'draft_memory_batch',drafts:batch.drafts}:{kind:'clarify_memory'};
  const draft = draftMemoryFromChat(text);
  if (draft) return {kind:'draft_memory',draft};
  if (/^what do you remember about me[.?!]?$/i.test(message)) return {kind:'recall_memory',scope:'all'};
  const update = message.replace(/[.!?]+$/, '');
  // Explicit delay only. A class running late is not evidence of spare time.
  const location="(?:class|uni(?:versity)?|work|tuition|academy|school|lecture)";
  const delayClause="(?:(?:i am|i'm|i’m|im|i will be|i'll be|i’ll be) (?:leaving "+location+" late|(?:running )?late (?:leaving|getting out of) "+location+")|(?:my )?(?:class|lecture|work|tuition|academy|school) (?:is running late|ran late|is going to finish late)|i (?:will leave|may leave) "+location+" late|(?:please )?(?:reschedule|move) (?:my )?delayed study(?: session)?)";
  // A future date must be explicit, never inferred from being late.
  const tomorrowDelay=new RegExp("^(?:(?:please )?(?:reschedule|move) (?:my )?delayed study(?: session)? (?:to )?tomorrow|"+delayClause+"(?: today)?[.,;] ?(?:i(?: am|'m|’m) free|i will be free|i'll be free|i’ll be free) tomorrow)(?: from ("+CHAT_CLOCK_SOURCE+") to ("+CHAT_CLOCK_SOURCE+"))?[.!?]?$","i").exec(message);
  if(tomorrowDelay){
    const window=tomorrowDelay[1]?normalizeChatClockRange(tomorrowDelay[1],tomorrowDelay[2]):null;
    return {kind:'study_delay',window:{start:'',end:'',...window,dayOffset:1}};
  }
  const delay=new RegExp("^"+delayClause+"(?: today)?(?:[.,;] ?(?:i(?: am|'m|’m) free|i will be free|i'll be free|i’ll be free) from ("+CHAT_CLOCK_SOURCE+") to ("+CHAT_CLOCK_SOURCE+"))?[.!?]?$","i").exec(message);
  if(delay){const window=delay[1]?normalizeChatClockRange(delay[1],delay[2]):null;return window?{kind:'study_delay',window}:{kind:'study_delay'};}
  // Reported finish/delay estimates are not travel or rest estimates. Ask for
  // an actual free window even when the user provides a class end clock.
  if(new RegExp("^"+delayClause+"(?: today)?(?:[,.;] ?| )(?:(?:i(?: am|'m|’m) free|i will be free|i'll be free|i’ll be free) from .+|(?:i will leave|i'll leave|i’ll leave|class ends|class will end|tuition ends|tuition will end) at .+|by .+)$","i").test(update))return {kind:'study_delay'};

  const tripStatus = parseDepartureReport(update, location);
  if(tripStatus)return tripStatus;
  if (/^(?:help me catch up(?: on (?:my )?(?:study|studying|missed study sessions))?|catch up on (?:my )?study|reschedule (?:my )?missed study(?: sessions)?|i(?: am|'m|’m) behind on (?:my )?(?:study|studying))[.!?]?$/i.test(message)) {
    return {kind:'study_catch_up'};
  }
  const agendaBatch=parseChatAgendaWindows(text);
  if(agendaBatch)return {kind:'agenda_batch_windows',drafts:agendaBatch==='invalid'?null:agendaBatch};
  const studyBatch=parseChatStudyWindows(text);
  if(studyBatch)return studyBatch==='invalid'?{kind:'clarify',reason:'window_clock'}:{kind:'study_slots_batch',drafts:studyBatch};
  // A clock request opens a review, never silently enables reminders or
  // invents AM/PM. A single explicit tomorrow window is supported;
  // mixed dates or vague multi-day requests never create a draft.
  if (/^(?:please )?(?:plan (?:my )?(?:quiet )?study(?: time)?|find (?:me )?time to study|schedule (?:my )?study)(?: today)?[.!?]?$/i.test(message))
    return {kind:'study_slots'};
  const studyCommand='(?:please )?(?:plan (?:my )?(?:quiet )?study(?: time)?|find (?:me )?time to study|schedule (?:my )?study)';
  const range=' from ('+CHAT_CLOCK_SOURCE+') to ('+CHAT_CLOCK_SOURCE+')';
  const namedStudyWindow=new RegExp('^'+studyCommand+' (on [0-9]{4}-[0-9]{2}-[0-9]{2})'+range+'[.!?]?$','i').exec(message);
  if(namedStudyWindow){const window=normalizeChatClockRange(namedStudyWindow[2],namedStudyWindow[3]);return window?{kind:'study_slots',dateText:namedStudyWindow[1].toLowerCase(),window}:{kind:'clarify',reason:'window_clock'};}
  if(new RegExp('^'+studyCommand+' on [0-9]{4}-[0-9]{2}-[0-9]{2} from(?: |$)','i').test(message))return {kind:'clarify',reason:'window_clock'};
  const tomorrowWindow=new RegExp('^'+studyCommand+' tomorrow'+range+'[.!?]?$','i').exec(message);
  if(tomorrowWindow){const window=normalizeChatClockRange(tomorrowWindow[1],tomorrowWindow[2]);return window?{kind:'study_slots',window:{...window,dayOffset:1}}:{kind:'clarify',reason:'window_clock'};}
  const studyWindow=new RegExp('^'+studyCommand+'(?: today)?'+range+'(?: today)?[.!?]?$','i').exec(message);
  if(studyWindow){const window=normalizeChatClockRange(studyWindow[1],studyWindow[2]);return window?{kind:'study_slots',window}:{kind:'clarify',reason:'window_clock'};}
  const dayCommand='(?:please )?(?:plan (?:my )?(?:day|tasks|agenda|free time)|find (?:me )?time for my tasks)';
  const dayWindow=new RegExp('^'+dayCommand+'(?: today)?'+range+'(?: today)?[.!?]?$','i').exec(message);
  if(dayWindow){const window=normalizeChatClockRange(dayWindow[1],dayWindow[2]);return window?{kind:'day_window',...window}:{kind:'clarify',reason:'window_clock'};}
  if(new RegExp('^(?:'+studyCommand+'|'+dayCommand+')(?: today| tomorrow)? from\\b','i').test(message))return {kind:'clarify',reason:'window_clock'};
  const edit=parseOneOffTaskEditRequest(text);
  if(edit)return edit==='clarify'?{kind:'clarify',reason:'task_edit'}:{kind:'move_task',request:edit};
  const move = parseTaskMoveRequest(message);
  if (move) return {kind:'move_task',request:move};
  if(/^(?:please )?(?:move|reschedule)\s+.+/i.test(message))return {kind:'clarify',reason:'move_clock'};
  if(/^(?:please )?(?:check (?:my )?project files|review (?:my )?folder evidence|check (?:my )?work in a folder|review project files)[.!?]?$/i.test(message))return {kind:'file_folder_review'};
  const fileClue = /^(?:show (?:me )?(?:the )?)?file clue for\s+(.+?)\??$/i.exec(message);
  if (fileClue && fileClue[1].trim()) return {kind:'file_clue', project:fileClue[1].trim()};
  const recall = /^what do you remember about (?:my )?(study|routine|rest|personal(?: preferences| context)?|interests)[.?!]?$/i.exec(message);
  if (recall) {const kind=recall[1].toLowerCase();return {kind:'recall_memory',scope:kind.startsWith('personal')||kind==='interests'?'personal':kind as MemoryScope};}
  if (/^(?:study progress|(?:show|tell) me (?:about )?my study progress|how much (?:did i study|have i studied)(?: this week)?)[.?!]?$/i.test(message)) {
    return { kind: 'study_progress' };
  }
  if (/^(?:what questions did i get wrong|which (?:recall|revision|quiz) questions did i (?:miss|get wrong)|(?:show(?: me)?|review|revisit|practi[cs]e) (?:my )?(?:missed (?:recall|revision)(?: questions| cards)?|missed quiz questions|questions i got wrong))[.?!]?$/i.test(message))return {kind:'revision_missed'};
  if (/^(?:what (?:should|can|do) i (?:need to )?revise (?:this week|over the next seven days)|(?:show(?: me)?|tell me) (?:my )?(?:revision week|recall week|weekly (?:revision|recall)|revision forecast|recall forecast))[.?!]?$/i.test(message)) {
    return {kind:'revision_week'};
  }
  if (/^(?:what (?:should|can|do) i (?:need to )?revise(?: today| next)?|(?:show|tell) me (?:my )?(?:due revision|due flashcards|revision cards)|(?:do i have|any) (?:any )?(?:revision|flashcards|cards) due(?: today)?|revision due|due flashcards|what(?: is|'s|’s) due for revision)[.?!]?$/i.test(message)) {
    return {kind:'revision_due'};
  }
  if (/^(?:what (?:should|can) i study next|what(?: is|'s|’s) my next study session|next study session)[.?!]?$/i.test(message)) {
    return { kind: 'study_next' };
  }
  const dateQuery = /^(?:when is|what(?: is|'s|’s)) my next (exam|deadline)[.?!]?$/i.exec(message);
  if (dateQuery) return { kind: 'next_deadline', examOnly: dateQuery[1].toLowerCase() === 'exam' };
  if (isExplicitRestNow(message)) {
    return { kind: 'rest' };
  }
  const availability=parseFreeWindow(message);
  if(availability)return availability;
  const requested = /^(?:please )?(?:add(?: a)? task\s*[:–-]\s*|add\s*:\s*|i need to\s+|i have to\s+)(.+)$/i.exec(message)?.[1];
  if (!requested || /\b(?:and (?:i )?(?:need|have|want) to|also i)\b/i.test(requested)) {
    return { kind: 'clarify' };
  }
  // The plain fallback uses the same explicit duration grammar, and never
  // saves residual dates, times or recurrence as an ordinary title.
  if(/[;\n]/.test(text))return {kind:'clarify'};
  const parsed=splitChatDuration(requested.trim().replace(/[.!?]+$/,''));
  const title=parsed.body.trim(),durationMinutes=parsed.minutes;
  if(parsed.invalid||!title||title.length>120||containsUnresolvedChatSchedule(title))return {kind:'clarify'};
  return { kind: 'draft', title, durationMinutes };
}
