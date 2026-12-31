import {detectChatSupport} from './chatSupport';
import {conversationIntent} from './chatConversation';
import {socialReplyIntent} from './socialConversation';

export type ListeningStyle='quiet'|'react';
export type ListeningTurn={message:string;reply:string;kind:'quiet'|'social'|'plan'|'support'};
export const LISTENING_MAX_TURNS=12;
export const LISTENING_MAX_TEXT=1000;

/** The explicit local-only break is not a general "listen" prefix, which
 * people often use to introduce an ordinary planning request. */
export function listeningRequest(text:string):boolean{
 const n=text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 return /^(?:please )?(?:just listen(?: to me)?|can you just listen(?: to me)?|i just want you to listen|open private listening|let me talk without advice)$/.test(n);
}
/** Explicit inline syntax is reserved so the ordinary chat history cannot
 * accidentally retain the private text. It becomes an unsent private draft. */
export function listeningInlineDraft(message:string):string|null{
 const match=/^\s*(?:just listen|open private listening)\s*:\s*([\s\S]*)$/i.exec(message);
 return match?match[1].trim():null;
}
const quiet=['Mm-hm.','Go on.','Take your time.','I’m here.','Okay.','Keep going if you like.','No need to rush.','You can leave it there or carry on.'];
const generic=['Go on. What happened next?','You don’t have to wrap it up neatly.','Mm. Carry on.','You can tell it however you like.','Take your time.','And then?','No need to explain every detail.','I won’t turn this into homework.'];
const end=['Okay. We can leave it there.','Alright. Stay a bit or head back when you’re ready.','Got it. No need to add anything else.'];
const presence=['I’m here in this chat. You can keep typing.','Yes. Take your time.','I’m here. No productivity lecture.'];
const hard=['That sounds rough. No need to fix it all right now.','Oof. You can tell me more if you want.','That can be a lot. Take your time.'];
const success=['Oh, nice! Were you expecting that?','That’s good news. Tell me the best part if you like.','Hey, give yourself a moment for that.'];
const people=['That can sting. Go on if you want.','It sounds like this matters to you. I won’t jump to conclusions.','Mm. You can say what happened without having to explain anyone else.'];
const feelings=['That sounds uncomfortable. No need to explain it away.','Mm. You can feel that without having to make a decision right now.','It’s okay to say what you’re feeling.'];
const funny=['That took a turn. What happened next?','Well, that’s a plot twist.','That sounds rather absurd. Go on.'];
const repair=['Fair. I can keep my replies shorter.','Okay, I won’t push.','Got it. No grand speech.'];
const explicitPlan=/^(?:(?:please )?(?:add|create|delete|archive|move|reschedule|complete|mark|undo) (?:my |a |the )?(?:task|routine|deadline|study session|reminder)\b|(?:add task|remind me to|plan my day|open agenda|set a reminder)\b)/i;
function fresh(bank:readonly string[],prior:readonly ListeningTurn[]):string{
 const replies=prior.map(t=>t.reply);
 return [...bank].sort((a,b)=>replies.lastIndexOf(a)-replies.lastIndexOf(b))[0];
}
/** This is a bounded set of acknowledgements, not semantic understanding,
 * not AI, not a crisis assessment and never an executable planner intent.
 * The UI owns ephemeral input/history and never passes it to normal chat. */
export function appendListeningTurn(prior:readonly ListeningTurn[],message:string,style:ListeningStyle):ListeningTurn[]|null{
 const text=message.trim();if(!text||text.length>LISTENING_MAX_TEXT)return null;
 const normalized=text.toLowerCase().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const support=detectChatSupport(text);
 let reply:string,kind:ListeningTurn['kind']='social';
 if(support){
  kind='support';
  reply=support==='urgent'?'I’m glad you told me. Are you in immediate danger? If you might hurt yourself, call local emergency services now and ask someone you trust to stay with you. I can’t contact anyone for you.':'That sounds painful. You don’t have to fix anything right now. If you can, tell someone you trust how you’re doing.';
 }else if(explicitPlan.test(text)){
  kind='plan';reply='This pause doesn’t change your plan. End it and return to regular chat if you want to do that.';
 }else if(/^(?:the end|that'?s all|that was all|i'?m done talking|i am done talking|nothing else)$/.test(normalized)){
  reply=fresh(end,prior);
 }else if(/^(?:are you listening|are you still there|you there|are you there|hello\?? anyone)$/.test(normalized)){
  reply=fresh(presence,prior);
 }else if(style==='quiet'){
  kind='quiet';reply=fresh(quiet,prior);
 }else{
  const casual=conversationIntent(text),social=socialReplyIntent(text,'story');
  reply=casual==='good_news'||social==='social_achievement'||social==='social_day_good'?fresh(success,prior):
    casual==='setback'||casual==='low_mood'||casual==='tired'||social==='social_setback'||social==='social_day_hard'||social==='social_busy'?fresh(hard,prior):
    social==='social_people'||social==='social_miss'?fresh(people,prior):
    social==='social_excluded'||social==='social_jealous'||social==='social_friend_worry'||social==='social_boundaries'?fresh(feelings,prior):
    social==='social_amused'?fresh(funny,prior):
    casual==='annoyed'||casual==='quiet'||casual==='frustrated'?fresh(repair,prior):
    fresh(generic,prior);
 }
 return [...prior,{message:text,reply,kind}].slice(-LISTENING_MAX_TURNS);
}
