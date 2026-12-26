import {pickFreshReply} from '../voice/pickFreshReply';
import type {ChatVoice} from './chatConversation';

export type ChatActionReaction=
 | {kind:'task_done'|'task_pending'|'task_created';title:string}
 | {kind:'batch_saved';count:number}
 | {kind:'task_review';title:string}
 | {kind:'work_suggestion';title:string;minutes:number;restMinutes:number}
 | {kind:'study_slots_review'|'folder_evidence_review'|'day_window_review'}
 | {kind:'no_fit'|'choose_free_time'|'rest'|'leave_open'|'move_cancelled'|'status_unknown'|'no_date'|'draft_discarded'};

/**
 * Spoken copy is separate from the planner command. Each branch is passed
 * only after the caller verifies its factual outcome. No action or reward
 * changes are made here. The first variants preserve the clear canonical
 * confirmation, subsequent ones sound less like a repeated receipt.
 */
export function chatActionReply(reaction:ChatActionReaction,previous:readonly string[],voice?:ChatVoice):string{
 let lines:readonly string[];
 switch(reaction.kind){
  case 'task_done':{
   const t='“'+reaction.title+'”';
   lines=[
    'Nice, '+t+' is marked done in Agenda.',
    'Done. '+t+' is checked off in Agenda.',
    'There we go. Agenda shows '+t+' as finished.',
    'One less thing: '+t+' is marked done.',
    'I checked the list. '+t+' is done.',
   ];break;
  }
  case 'task_pending':{
   const t='“'+reaction.title+'”';
   lines=[
    t+' is back on your pending list.',
    'Alright, '+t+' is open again in Agenda.',
    'Kept '+t+' pending; you can mark it later.',
    'There. '+t+' is no longer marked done.',
    'I checked Agenda: '+t+' is pending again.',
   ];break;
  }
  case 'task_created':{
   const t='“'+reaction.title+'”';
   lines=[
    'Added '+t+' to today’s Agenda. No reminder set.',
    'There, '+t+' is on today’s list. It doesn’t have an alarm.',
    t+' is in Agenda for today. Pick a time later if you want a reminder.',
    'Got it. '+t+' is on your list for today, unscheduled.',
    'Saved '+t+' for today. I didn’t set a time or reminder.',
   ];break;
  }
  case 'task_review':{
   const t='“'+reaction.title+'”';
   lines=[
    'Let’s confirm the task first; I won’t mark it until you say so.',
    'You mean '+t+', right? Check it below first.',
    'Have a look at '+t+' before we change its mark.',
    'Okay, '+t+'. You make the final call in the review.',
   ];break;
  }
  case 'batch_saved':{
   const quantity=reaction.count+' task'+(reaction.count===1?'':'s');
   lines=[
    'Saved '+quantity+' to your Agenda. No reminders set.',
    'There we go, '+quantity+' in Agenda. No alarms yet.',
    'Added '+quantity+' to the dates you picked. Nothing is scheduled.',
    'Saved '+quantity+' to the dates you chose. No alarms.',
   ];break;
  }
  case 'work_suggestion':{
   const t='“'+reaction.title+'”',m=reaction.minutes+' minutes',r=reaction.restMinutes;
   const rest=r?'After '+r+' minutes for rest, ':'';
   lines=[
    rest+t+' fits. About '+m+'. I haven’t moved anything.',
    (r?'Take your '+r+'-minute break first. Then ':'')+t+' fits into the gap. About '+m+'. Nothing moved.',
    (r?'After your break, ':'')+'you could do '+t+' in about '+m+'. The schedule stays as it is.',
    'How about '+t+'? It’s about '+m+(r?', after '+r+' minutes to rest.':'.')+' I haven’t changed your plan.',
   ];break;
  }
  case 'folder_evidence_review': lines=[
   'Choose a folder on your computer. We’ll check names only; nothing gets marked done.',
   'Let’s look for file clues. Pick the folder yourself, then review any matches.',
   'I can check filenames you choose to share, not the work inside them.',
   'You decide which folder to check. I won’t open the files or change your progress.',
  ];break;
  case 'day_window_review':lines=[
   'Let’s see what actually fits in that window. Nothing moves until you decide.',
   'I’ll leave the rest of your day alone. Have a look at these times.',
   'Okay, just that stretch of time. We don’t have to fill every minute.',
   'Here’s your window. Check the suggestions before saving anything.',
  ];break;
  case 'study_slots_review': lines=[
   'Let’s find room for study without eating up your breaks. Check the times before saving.',
   'Okay, let’s see what fits around the rest of your day. Nothing is booked yet.',
   'Choose a quiet window. We’ll leave the rest of your plan alone.',
   'We can find a study slot without turning on another alarm. Have a look first.',
  ];break;
  case 'no_fit': lines=[
   'Nothing fits around your scheduled tasks and timed study sessions. You can leave that time free.',
   'That gap is too tight for the things on your list. Leave it free if you like.',
   'You already have commitments around then. I wouldn’t squeeze another task in.',
   'Nothing on the list fits in the available time. No need to force it.',
  ];break;
  case 'choose_free_time':lines=[
   'Want to rest, see one thing you could do, or leave the time open?',
   'A little free time, then. Rest, one small task, or nothing at all?',
   'We can leave it free. Want a task suggestion or would you rather rest?',
   'Your choice: take a break, see what fits, or just keep the gap open.',
  ];break;
  case 'rest':lines=[
   'Take the break. I haven’t moved anything or set a reminder.',
   'Go rest. Your plan stays as it is.',
   'Okay, a proper break. No extra task or alarm.',
   'Leave the list alone for a bit. Nothing has been changed.',
   'Rest it is. I won’t fill that time with anything.',
  ];break;
  case 'leave_open':lines=[
   'Left it open. No task or reminder added.',
   'Okay, the time is yours. Nothing added.',
   'Then we leave it free. No changes.',
   'Fine by me. The plan stays exactly as it was.',
  ];break;
  case 'move_cancelled':lines=['Kept the old time. Nothing moved.','Alright, no move. Same time as before.','Left that task where it was.'];break;
  case 'status_unknown':lines=['I couldn’t verify the change in Agenda. Refresh before trying again.','I can’t confirm the new mark yet. Check Agenda first.','Not sure that went through. Refresh the list before you retry.'];break;
  case 'no_date':lines=['Leave the date blank if you don’t know it yet.','No need to guess the deadline. You can add it later.'];break;
  case 'draft_discarded':lines=['Draft discarded. Nothing added.','Okay, I dropped the draft. Agenda is unchanged.','Left the list alone. Nothing was added.'];break;
 }
 // Firm nudges may be useful while suggesting work, but they must never
 // change the meaning of a rest choice or a confirmed factual receipt.
 if(reaction.kind==='work_suggestion'&&voice?.intensity===3&&reaction.restMinutes===0){
  lines=[...lines,'If you want to work, “'+reaction.title+'” fits in '+reaction.minutes+' minutes. I haven’t changed the schedule.'];
 }
 return pickFreshReply(lines,previous);
}
