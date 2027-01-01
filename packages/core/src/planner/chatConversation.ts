import {isExplicitRestNow} from './chatRestIntent';
import {sortTasksUrgentFirst,taskClockNeedsReview,type HomeTaskItem} from '../home/taskOrdering';
import {agendaTaskDisplayLabels} from './agendaTaskFilter';
import {getTrustTier} from '../rules/types';
export type ChatVoice={trust:number;intensity:number};

import {chatVoiceBank,type CasualIntent} from './chatVoiceBank';
import {pickFreshReply} from '../voice/pickFreshReply';
export type TodayConversationIntent='today_plan'|'today_progress'|'today_count';
export type ConversationIntent=CasualIntent|TodayConversationIntent;

function clean(message:string){return message.toLowerCase().trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');}
export function conversationIntent(message:string):ConversationIntent|null {
 // Recognize a small set of casual texting suffixes, not arbitrary prose.
 // The result is only used for exact read-only conversational phrases; no
 // task/date/reminder parsing is broadened by this normalization.
 const s=clean(message.replace(/(?:\s|[.!?]|😭|😩|😫|😴|🥲|😂|😅|🙂|🙃|🥺|😔|😞|🙄|😒|👍|❤️|❤|✨|😎|🤔|😐)+$/u,'')).replace(/\bu\b/g,'you').replace(/\brn\b/g,'right now');
 if(/^(?:(?:hi+|he+y+|hello+|hiya|yo)(?: x| pal)?[, ]+)?(?:how are you|how's it going|what's up|how is your day|how's your day)(?: x)?$/.test(s))return 'ask_x';
 if(/^(hi+|he+y+|hello+|hiya|yo|good (morning|afternoon|evening))( x| pal)?$/.test(s))return 'greeting';
 if(/^(thanks|thank you|ty|thx|thanks x|thank you x|thanks pal|thank u|thank u x|ty x)$/.test(s))return 'thanks';
 if(/^(i'm|i am|im|i feel|feeling) (really |so |very |a bit |too )?(tired|exhausted|sleepy|drained|burnt out)( today| right now)?$/.test(s)||/^(so tired|tired|exhausted|drained)( today| right now)?$/.test(s))return 'tired';
 if(/^(motivate me|i need some motivation|give me some motivation|i feel lazy|i don't feel like working)$/.test(s))return 'encouragement';
 if(/^(what('?s| is) left (for )?today|what (do|should|can) i (have to |need to )?do today|what('?s| is) on (my )?(agenda|list) today|show (me )?(my )?(tasks|agenda|plan)( for today)?|today'?s? (tasks|plan|agenda))$/.test(s))return 'today_plan';
 if(/^(how (many tasks have i (done|completed)|much (have i done|did i do)( today)?)|how am i doing today|today'?s? progress|what have i (done|completed) today)$/.test(s))return 'today_progress';
 // Counts are distinct from motivational progress questions and from an
 // explicit list request. Require today's task/list context; do not treat
 // an unqualified "how many?" as a reference to a previous review.
 const counts=s.replace(/^x,? /,'').replace(/ please$/,'');
 if(/^how many (?:tasks|to-dos) (?:(?:are )?(?:still )?(?:left|pending|unfinished|open|done|completed|skipped)|do i (?:still )?have left|have i (?:checked off|skipped|not finished|finished|done|completed))(?: (?:for )?today)$/.test(counts)
   ||/^how many (?:pending|unfinished|open|remaining|completed|done|skipped) (?:tasks|to-dos)(?: (?:do i (?:still )?have|are there))? (?:for )?today$/.test(counts))return 'today_count';
 if(/^(i'm stuck|im stuck|i am stuck|i can't focus|i cant focus|i cannot focus|i keep procrastinating|i don't know where to start|i dont know where to start|too much to do|i have too much to do)( right now| today)?$/.test(s))return 'stuck';
 if(/^(i'm|im|i am|i feel|feeling) (really |so |very |a bit )?(sad|lonely|upset|down)( today| right now)?$/.test(s))return 'low_mood';
 if(/^(help|what can you do|how do i use (this|you)|what can you help me with)$/.test(s))return 'help';
 if(/^(h+m+|u+m+|u+h+|idk|i don'?t know|i do not know|i have no idea|not sure|i'?m not sure|i am not sure|maybe|i guess|let me think)$/.test(s))return 'hesitant';
 if(/^(wait|wait a (?:sec|second|minute)|hold on|hang on|one (?:sec|second|minute)|just a (?:sec|second|minute)|give me a (?:sec|second|minute)|gimme a minute|brb|be right back)$/.test(s))return 'pause';
 if(/^(what do you mean|what does that mean|i don'?t understand|i do not understand|i don'?t get it|i do not get it|i'?m confused|i am confused|im confused|this is confusing|i'?m so confused|i am so confused|im so confused|i don'?t get what you mean)$/.test(s))return 'confused';
 if(/^(ugh+|urgh+|a+h{2,}|wth|wtf|what the heck|this is (?:frustrating|annoying)|i'?m (?:so |really )?frustrated|i am (?:so |really )?frustrated|im (?:so |really )?frustrated|i'?m overwhelmed|i am overwhelmed|im overwhelmed)$/.test(s))return 'frustrated';
 if(/^(i'm|im|i am|feeling) (so |really |very )?bored( right now)?$/.test(s)||/^(bored|boredd+|nothing to do)$/.test(s))return 'bored';
 if(/^(are you there|you there|hello\?? anyone|anyone there|x+|hey x are you there|still there)$/.test(s))return 'presence';
 if(/^(how are you|how'?s it going|what are you doing|what are you up to|what'?s up)( x)?$/.test(s))return 'ask_x';
 if(/^(?:(?:can|may|could) i tell you (?:a|my) story|wanna hear (?:a|my) story|(?:i have|i've got) a story(?: to tell(?: you)?)?|i (?:want|wanna) (?:to )?tell you a story)(?: right now)?$/.test(s))return 'story_invite';
 if(/^(wanna chat|let'?s talk|can we talk|can you talk|wanna talk|i just want to talk|i wanna talk|i just wanna talk|can i vent|just checking in|can i tell you something|listen|tell you something|guess what)( right now)?$/.test(s))return 'small_talk';
 if(/^(tell me (a joke|something funny)|make me laugh|say something funny|give me a joke)$/.test(s))return 'joke';
 if(/^(i did it|i passed|i won|good news|i'm (so |really )?happy|i am (so |really )?happy)$/.test(s))return 'good_news';
 if(/^(i failed|i messed up|i lost|bad news|i got rejected|that went badly|i got a bad grade)$/.test(s))return 'setback';
 if(/^(sorry|i'm sorry|im sorry|my bad|sorry x|i apologize|forgive me)$/.test(s))return 'apology';
 if(/^(bye+|goodbye|see you|see ya|see you later|good night|goodnight|i'm going now|im going now)( x| pal)?$/.test(s))return 'farewell';
 if(/^(you ignored me|you ignore me|you ignoring me|are you ignoring me|why are you ignoring me|why do you ignore me|why (?:are you )?so slow|why are you so quiet|you don'?t talk (?:to me )?(?:anymore|now))$/.test(s))return 'attention_repair';
 if(/^(you're|you are|youre) (not listening|annoying|being annoying|boring|so boring|not helping)$/.test(s)||/^(you don't get it|that's annoying|i don't like that|not funny|that wasn't funny)$/.test(s))return 'annoyed';
 if(/^(shut up|be quiet|quiet please|stop talking|don't talk|dont talk)$/.test(s))return 'quiet';
 if(/^(you are silly|you're silly|silly x|you look funny|you are funny|you're funny|lol x|haha x|you dork|you goof|you dummy)$/.test(s))return 'tease';
 return null;
}

/** Only resolve clear answers to a displayed, still-live choice. No execution on generic yes. */
export function freeWindowAnswer(message:string):'rest'|'work'|'leave'|null{
 const s=clean(message);
 if(isExplicitRestNow(s))return 'rest';
 if(/^(work|suggest (a task|something|one small task)|(?:show|give) me (a task|something|one small task|one task)|one small (?:task|thing)(?: please)?|let'?s work|i want to work)$/.test(s))return 'work';
 if(/^(leave (it )?(open|free)|nothing|not now|neither|skip)$/.test(s))return 'leave';
 return null;
}
export function conversationalReply(intent:CasualIntent,previous:readonly string[],voice?:ChatVoice):string {
 const bank=chatVoiceBank[intent];
 const tier=voice?getTrustTier(voice.trust):undefined;
 const mood=voice?.intensity===1?'mild':voice?.intensity===3?'strict':undefined;
 // A strict reminder is not a strict greeting. Social questions do not
 // become homework prompts just because the user chose firmer nudges.
 const preferred=[...(mood?bank[mood]??[]:[]),...(tier&&tier!=='sus'?bank[tier]??[]:[])];
 return pickFreshReply([...preferred,...bank.base],previous);
}
export function todayChatReply(intent:TodayConversationIntent,tasks:readonly HomeTaskItem[],now:Date,previous:readonly string[],voice?:ChatVoice):string {
 const done=tasks.filter(t=>t.status==='done').length;
 const open=tasks.filter(t=>t.status==='pending');
 const skipped=tasks.filter(t=>t.status==='skipped').length;
 if(intent==='today_count')return `${done} done, ${open.length} left, ${skipped} skipped in today’s saved task list.`;
 if(!tasks.length)return previous.at(-1)==='There’s nothing on your Agenda today. Want to add something or keep the day free?'
   ?'Your task list is empty today. You can leave it that way.':'There’s nothing on your Agenda today. Want to add something or keep the day free?';
 const summary=done+' done, '+open.length+' left'+(skipped?', '+skipped+' skipped':'')+'.';
 if(!open.length)return summary+' Nothing unfinished on your task list.';
 if(intent==='today_progress'){
  const variants=done?[' No need to do everything at once.',' The work you did is counted.',' Pick the next useful thing when you’re ready.']:[' No need to do everything at once.',' Start with one item if you have the energy.',' Nothing checked off yet. You can start whenever you’re ready.'];
  if(voice?.intensity===3)variants.unshift(' Choose one realistic priority next.');
  else if(voice?.intensity===1)variants.unshift(' You can take a break before choosing what’s next.');
  return summary+[...variants].sort((a,b)=>previous.lastIndexOf(summary+a)-previous.lastIndexOf(summary+b))[0];
 }
 const pending=sortTasksUrgentFirst(open,now);
 const labels=agendaTaskDisplayLabels(tasks);
 const next=pending.slice(0,3).map(t=>'• '+(labels.get(t.id)??t.title)+(taskClockNeedsReview(t)?' · time needs review (no alarm)':t.schedule_time?' · '+t.schedule_time.slice(0,5):'')+(t.duration_min?' · '+t.duration_min+' min':'')).join('\n');
 return summary+' Here’s what’s on your task list:\n'+next+(pending.length>3?'\n'+(pending.length-3)+' more in Agenda.':'');
}
