import {sortTasksUrgentFirst,type HomeTaskItem} from '../home/taskOrdering';

export type ConversationIntent='greeting'|'thanks'|'tired'|'encouragement'|'today_plan'|'today_progress'|'help'|'small_talk';

const lines:Record<Exclude<ConversationIntent,'today_plan'|'today_progress'>,readonly string[]>={
 greeting:['Hey. What are we doing today?','Oh, hey. Tell me what’s on your mind.','Hi! Planning something or just stopping by?','There you are. Need a hand with anything?'],
 thanks:['Anytime.','You’re welcome.','Glad that helped.','Of course.'],
 tired:['Sounds like you’ve had enough for now. Take a breather; your plans can wait.','No need to squeeze work into every spare minute. Rest if you need it.','Let’s not pile more onto today. Want to rest, or just talk for a bit?'],
 encouragement:['Start with one small thing. It doesn’t have to be perfect.','You don’t have to clear the whole list today. One useful step is still a step.','Pick the manageable bit first. We can leave the rest alone for now.'],
 help:['I can review today’s tasks, find the next study session, or draft something for Agenda. Tell me what you want to do.','Try asking what’s left today, when your next exam is, or what fits in a free half hour. I won’t change plans without your review.'],
 small_talk:['I’m here. Want to talk, or are you in the mood to plan something?','Not everything needs to be about tasks. What’s up?','We can just chat for a minute. No agenda required.'],
};

function clean(message:string){return message.toLowerCase().trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');}
export function conversationIntent(message:string):ConversationIntent|null {
 const s=clean(message);
 if(/^(hi|hey|hello|hiya|yo|good (morning|afternoon|evening))( x)?$/.test(s))return 'greeting';
 if(/^(thanks|thank you|ty|thx|thanks x|thank you x|thanks pal)$/.test(s))return 'thanks';
 if(/^(i'm|i am|im|i feel|feeling) (really |so |very |a bit |too )?(tired|exhausted|sleepy|drained|burnt out)( today| right now)?$/.test(s))return 'tired';
 if(/^(motivate me|i need some motivation|give me some motivation|i feel lazy|i don't feel like working)$/.test(s))return 'encouragement';
 if(/^(what('?s| is) left (for )?today|what (do|should|can) i (have to |need to )?do today|what('?s| is) on (my )?(agenda|list) today|show (me )?(my )?(tasks|agenda|plan)( for today)?|today'?s? (tasks|plan|agenda))$/.test(s))return 'today_plan';
 if(/^(how (many tasks have i (done|completed)|much (have i done|did i do)( today)?)|how am i doing today|today'?s? progress|what have i (done|completed) today)$/.test(s))return 'today_progress';
 if(/^(help|what can you do|how do i use (this|you)|what can you help me with)$/.test(s))return 'help';
 if(/^(how are you|what'?s up|wanna chat|let'?s talk|can we talk|i just want to talk)$/.test(s))return 'small_talk';
 return null;
}

/** Only resolve clear answers to a displayed, still-live choice. No execution on generic yes. */
export function freeWindowAnswer(message:string):'rest'|'work'|'leave'|null{
 const s=clean(message);
 if(/^(rest|take a break|i (want|need) to rest|i want a break|let me rest)$/.test(s))return 'rest';
 if(/^(work|suggest (a task|something|one small task)|(?:show|give) me (a task|something|one small task|one task)|one small (?:task|thing)(?: please)?|let'?s work|i want to work)$/.test(s))return 'work';
 if(/^(leave (it )?(open|free)|nothing|not now|neither|skip)$/.test(s))return 'leave';
 return null;
}
export function conversationalReply(intent:Exclude<ConversationIntent,'today_plan'|'today_progress'>,previous:readonly string[]):string {
 const choices=lines[intent];
 // Prefer the least recently used line rather than random repetition.
 return [...choices].sort((a,b)=>previous.lastIndexOf(a)-previous.lastIndexOf(b))[0];
}
export function todayChatReply(intent:'today_plan'|'today_progress',tasks:readonly HomeTaskItem[],now:Date,previous:readonly string[]):string {
 const done=tasks.filter(t=>t.status==='done').length;
 const pending=sortTasksUrgentFirst(tasks.filter(t=>t.status==='pending'),now);
 const skipped=tasks.filter(t=>t.status==='skipped').length;
 if(!tasks.length)return previous.at(-1)==='There’s nothing on your Agenda today. Want to add something or keep the day free?'
   ?'Your task list is empty today. You can leave it that way.':'There’s nothing on your Agenda today. Want to add something or keep the day free?';
 const summary=done+' done, '+pending.length+' left'+(skipped?', '+skipped+' skipped':'')+'.';
 if(!pending.length)return summary+' Nothing unfinished on your task list.';
 if(intent==='today_progress')return summary+' No need to do everything at once.';
 const next=pending.slice(0,3).map(t=>'• '+t.title+(t.schedule_time?' · '+t.schedule_time.slice(0,5):'')+(t.duration_min?' · '+t.duration_min+' min':'')).join('\n');
 return summary+' Here’s what’s on your task list:\n'+next+(pending.length>3?'\n'+(pending.length-3)+' more in Agenda.':'');
}
