import {sortTasksUrgentFirst,type HomeTaskItem} from '../home/taskOrdering';
import {getTrustTier} from '../rules/types';
export type ChatVoice={trust:number;intensity:number};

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
 if(/^(hi+|he+y+|hello+|hiya|yo|good (morning|afternoon|evening))( x| pal)?$/.test(s))return 'greeting';
 if(/^(thanks|thank you|ty|thx|thanks x|thank you x|thanks pal|thank u|thank u x|ty x)$/.test(s))return 'thanks';
 if(/^(i'm|i am|im|i feel|feeling) (really |so |very |a bit |too )?(tired|exhausted|sleepy|drained|burnt out)( today| right now)?$/.test(s))return 'tired';
 if(/^(motivate me|i need some motivation|give me some motivation|i feel lazy|i don't feel like working)$/.test(s))return 'encouragement';
 if(/^(what('?s| is) left (for )?today|what (do|should|can) i (have to |need to )?do today|what('?s| is) on (my )?(agenda|list) today|show (me )?(my )?(tasks|agenda|plan)( for today)?|today'?s? (tasks|plan|agenda))$/.test(s))return 'today_plan';
 if(/^(how (many tasks have i (done|completed)|much (have i done|did i do)( today)?)|how am i doing today|today'?s? progress|what have i (done|completed) today)$/.test(s))return 'today_progress';
 if(/^(help|what can you do|how do i use (this|you)|what can you help me with)$/.test(s))return 'help';
 if(/^(how are you|what'?s up|wanna chat|let'?s talk|can we talk|i just want to talk|i'm bored|im bored|are you there|you there|how's it going|what are you doing|just checking in)$/.test(s))return 'small_talk';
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
type SmallIntent=Exclude<ConversationIntent,'today_plan'|'today_progress'>;
const tierVoice:Record<SmallIntent,Record<'sus'|'wary'|'grudging'|'reluctant',readonly string[]>>={
 greeting:{sus:['Oh. Hi. What’s the plan?','Hey. Need something?'],wary:['Hey, welcome back. What’s new?','Mm? Tell me what you’re up to.'],grudging:['Oi, hello! Planning or procrastinating?','Ah, you’re here. What’s going on?'],reluctant:['There you are! What’s the latest?','Hey, pal. What are we tackling, if anything?']},
 thanks:{sus:['Sure.','No problem.'],wary:['Of course. That’s what I’m here for.','Glad we figured it out.'],grudging:['Heh, anytime.','You’re welcome. One thing handled.'],reluctant:['Anytime, pal.','You did the hard part. I just helped with the plan.']},
 tired:{sus:['Then don’t force another task into the gap.','Take a moment. We can leave the list alone.'],wary:['Sounds like your energy’s low. Rest if you can.','The unfinished tasks can wait for a realistic time.'],grudging:['Oi, take a break. You’re not a machine.','Let’s not turn tired into a longer to-do list.'],reluctant:['Hey, it’s okay to leave some things for later.','A little rest, pal. Nothing has to be earned by overworking.']},
 encouragement:{sus:['Choose one clear next step.','Start with the part you actually understand.'],wary:['Pick one useful thing and try the first few minutes.','A small real start is better than a perfect imaginary one.'],grudging:['Alright, pick the easiest bit. Get a tiny win first.','Don’t negotiate with the whole list. One task, one step.'],reluctant:['Hey, you don’t have to be brilliant every hour. Just start where you can.','Come on, one tiny step. Then decide if you want another.']},
 help:{sus:['Ask for the Agenda, study progress or a reviewed task draft.','I can read your saved plans and help review changes.'],wary:['Tell me what you’re trying to get done. I can help organize it.','I can show your next commitment or make a draft you approve.'],grudging:['Give me the messy list. We can put it in order without saving anything yet.','Try “what’s left today?” or ask what fits in your next free slot.'],reluctant:['Tell me what’s on your plate. We’ll review it before touching your plans.','I can help sort tasks, exams, study time and breaks. You stay in charge.']},
 small_talk:{sus:['Yeah. What’s up?','We can talk. No plan needed.'],wary:['I’m here. Anything interesting happen today?','Oh, just hanging out? Fair enough.'],grudging:['No tasks for a minute? Excellent plan. What’s the gossip?','Well, look who came to waste time. What’s up?'],reluctant:['Hey, let’s put the planner away for a minute. What’s new?','Just visiting? Then we don’t need a serious agenda.']},
};
const intensityVoice:Record<SmallIntent,{mild:readonly string[];strict:readonly string[]}>={
 greeting:{mild:['Hi! Want to chat or plan something small?','Hey. Take your time.'],strict:['Hello. What do you need to work on?','Alright, tell me what you want to do.']},
 thanks:{mild:['Happy to help.','You’re very welcome.'],strict:['You’re welcome. Keep the useful part.','Good. That’s sorted.']},
 tired:{mild:['Rest is allowed. The list can wait.','You can take a break without feeling behind.'],strict:['If you’re exhausted, stop adding work. Choose a break.','Be honest about your energy. Reschedule what cannot fit.']},
 encouragement:{mild:['Want to try one tiny, manageable step?','It’s fine if the first step is small.'],strict:['Pick a task, choose the first action, and begin.','Make a realistic choice. Do one thing instead of planning everything.']},
 help:{mild:['Want me to show your plans or help draft a new one?','We can review one thing at a time.'],strict:['Specify the task, date or study topic. I’ll review before changing it.','Choose Agenda, study, or a new reviewed task.']},
 small_talk:{mild:['Sure. No task list required. What’s on your mind?','We can just hang out in chat a minute.'],strict:['I’m here. Talk, or do you want to get something sorted?','A short chat is fine. What’s up?']},
};
export function conversationalReply(intent:SmallIntent,previous:readonly string[],voice?:ChatVoice):string {
 const base=lines[intent];
 const tier=voice?getTrustTier(voice.trust):undefined;
 const mood=voice?.intensity===1?'mild':voice?.intensity===3?'strict':undefined;
 const preferred=mood?[...intensityVoice[intent][mood],...(tier?tierVoice[intent][tier]:[])]:tier?[...tierVoice[intent][tier]]:[];
 // Prefer fresh, persona-appropriate lines before ever repeating a response.
 const choices=[...new Set([...preferred,...base])];
 return [...choices].sort((a,b)=>previous.lastIndexOf(a)-previous.lastIndexOf(b))[0];
}
export function todayChatReply(intent:'today_plan'|'today_progress',tasks:readonly HomeTaskItem[],now:Date,previous:readonly string[],voice?:ChatVoice):string {
 const done=tasks.filter(t=>t.status==='done').length;
 const pending=sortTasksUrgentFirst(tasks.filter(t=>t.status==='pending'),now);
 const skipped=tasks.filter(t=>t.status==='skipped').length;
 if(!tasks.length)return previous.at(-1)==='There’s nothing on your Agenda today. Want to add something or keep the day free?'
   ?'Your task list is empty today. You can leave it that way.':'There’s nothing on your Agenda today. Want to add something or keep the day free?';
 const summary=done+' done, '+pending.length+' left'+(skipped?', '+skipped+' skipped':'')+'.';
 if(!pending.length)return summary+' Nothing unfinished on your task list.';
 if(intent==='today_progress'){
  const variants=done?[' No need to do everything at once.',' The work you did is counted.',' Pick the next useful thing when you’re ready.']:[' No need to do everything at once.',' Start with one item if you have the energy.',' Nothing to fabricate. The list is still yours to work through.'];
  if(voice?.intensity===3)variants.unshift(' Choose one realistic priority next.');
  else if(voice?.intensity===1)variants.unshift(' You can take a break before choosing what’s next.');
  return summary+[...variants].sort((a,b)=>previous.lastIndexOf(summary+a)-previous.lastIndexOf(summary+b))[0];
 }
 const next=pending.slice(0,3).map(t=>'• '+t.title+(t.schedule_time?' · '+t.schedule_time.slice(0,5):'')+(t.duration_min?' · '+t.duration_min+' min':'')).join('\n');
 return summary+' Here’s what’s on your task list:\n'+next+(pending.length>3?'\n'+(pending.length-3)+' more in Agenda.':'');
}
