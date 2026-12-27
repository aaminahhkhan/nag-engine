import {chatVoiceBank,type CasualIntent} from './chatVoiceBank';

/** A short-lived conversational turn, not memory or a pending planner action.
 * No user text, saved history, inferred fact, date request or action is stored.
 * Only the immediately preceding authored response may enable short replies.
 */
export type SocialContext='day'|'story'|'news'|'hard'|'people'|'work'|'repair'|'fun';
export type SocialReplyIntent=
  'social_day_good'|'social_day_hard'|'social_day_plain'|'social_achievement'|
  'social_setback'|'social_people'|'social_miss'|'social_busy'|'social_amused'|
  'social_decline'|'social_go_on'|'social_people_more'|'social_hard_more'|'social_news_more'|'social_repair_more'|'social_story_more';
export const SOCIAL_TURN_MS=10*60_000;
export type SocialScope={owner:string;day:string;zone:string};
export type SocialSeed=SocialScope&{topic:SocialContext;line:string;openedAt:number};
const contexts:Partial<Record<CasualIntent,SocialContext>>={
  greeting:'day',ask_x:'day',small_talk:'story',presence:'story',good_news:'news',setback:'hard',
  tired:'hard',low_mood:'hard',annoyed:'repair',frustrated:'repair',confused:'repair',stuck:'work',
  bored:'fun',joke:'fun',social_day_good:'day',social_day_hard:'hard',social_day_plain:'day',
  social_achievement:'news',social_setback:'hard',social_people:'people',social_miss:'people',
  social_busy:'work',social_amused:'fun',social_go_on:'story',social_people_more:'people',social_hard_more:'hard',
  social_news_more:'news',social_repair_more:'repair',social_story_more:'story',
};
export function makeSocialSeed(intent:CasualIntent,line:string,scope:SocialScope,now:number):SocialSeed|null{
  const topic=contexts[intent];
  if(!topic||!scope.owner||!Number.isFinite(now)||!Object.values(chatVoiceBank[intent]).some(lines=>lines.includes(line)))return null;
  if(intent==='greeting'&&!/\?$|tell me what happened today/i.test(line))return null;
  return {...scope,topic,line,openedAt:now};
}
export function currentSocialTopic(seed:SocialSeed|null,scope:SocialScope,now:number,last:{from:string;text:string}|undefined):SocialContext|null{
  if(!seed||!last||last.from!=='x'||last.text!==seed.line||
    scope.owner!==seed.owner||scope.day!==seed.day||scope.zone!==seed.zone||
    !Number.isFinite(now)||now<seed.openedAt||now-seed.openedAt>SOCIAL_TURN_MS)return null;
  return seed.topic;
}
function normalize(text:string){
  return text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\bu\b/g,'you')
    .replace(/\brn\b/g,'right now').replace(/(?:[.!?\s]|😭|😩|😫|😴|🥲|😂|😅|🙂|🙃|🥺|😔|😞|🙄|😒|👍|❤️|❤|✨|😎|🤔|😐)+$/u,'')
    .replace(/\s+/g,' ');
}
/** No broad sentiment guess, arbitrary story parsing, or generic yes/no.
 * Explicit whole social statements can stand alone. Short references are
 * interpreted only in a live conversation, after all planner commands.
 */
export function socialReplyIntent(text:string,topic:SocialContext|null):SocialReplyIntent|null{
  if(text.length>180||/[;\n]/.test(text))return null;
  const s=normalize(text);
  if(!s)return null;
  if(/^(?:my day was|today was|i had an?) (?:really |pretty |very |quite |such a )?(?:good|great|nice|lovely|wonderful|amazing|fun)(?: day)?$/.test(s))return 'social_day_good';
  if(/^(?:my day was|today was|i had an?) (?:really |pretty |very |quite |such a )?(?:bad|rough|long|hard|tough|hectic|awful|exhausting|tiring|stressful)(?: day)?$/.test(s))return 'social_day_hard';
  if(/^(?:my day was|today was|i had an?) (?:pretty |quite |very )?(?:normal|ordinary|boring|quiet|uneventful|okay|ok)(?: day)?$/.test(s))return 'social_day_plain';
  if(/^i (?:had|attended) (?:classes|lectures|lessons|tuition) all day$/.test(s)||/^i(?:'ve| have) been (?:studying|teaching|working) all day$/.test(s))return 'social_busy';
  if(/^i (?:got|received) (?:really |very )?(?:good|great|high|better) (?:marks|grades|results)$/.test(s)||
    /^i (?:passed|aced) (?:my |the )?(?:[a-z][a-z'’-]{0,24} ){0,4}(?:exam|test|interview|quiz)$/.test(s))return 'social_achievement';
  if(/^i (?:got|received) (?:really |very )?(?:bad|low|poor|disappointing) (?:marks|grades|results)$/.test(s)||
    /^i failed (?:my |the )?(?:[a-z][a-z'’-]{0,24} ){0,4}(?:exam|test|interview|quiz)$/.test(s))return 'social_setback';
  if(/^i (?:really |just |so )?miss (?:my (?:(?:best )?friend|sister|brother|family)|someone)$/.test(s))return 'social_miss';
  if(/^my (?:best )?friend (?:ignored me|didn't reply(?: to me)?|did not reply(?: to me)?|didn't talk to me|left without saying hi|didn't say hi)$/.test(s))return 'social_people';
  if(!topic)return null;
  // Declining conversation is not approval, dismissal or cancellation of
  // a review. Callers must not run this with a pending action.
  if(/^(?:not right now|not really|no thanks|maybe later|another time|i (?:don't|dont|do not) (?:want to talk(?: about it)?|feel like talking)|i'd rather not say|i would rather not say)$/.test(s))return 'social_decline';
  if(topic==='day'||topic==='hard'||topic==='work'){
    if(/^(?:i'm |im |i am |it was )?(?:pretty |quite |really )?(?:good|fine|great|not bad|doing fine|doing good)$/.test(s))return 'social_day_good';
    if(/^(?:i'm |im |i am |it was )?(?:pretty |quite |really )?(?:awful|rough|bad|exhausting|tiring|not great|not good)$/.test(s))return 'social_day_hard';
    if(/^(?:it was )?(?:okay|ok|same old|nothing much|nothing special|just normal|boring|ordinary|quiet)$/.test(s))return 'social_day_plain';
  }
  if(topic==='people'||topic==='hard'||topic==='story'){
    if(/^i (?:really |just )?miss (?:her|him|them)$/.test(s))return 'social_miss';
    if(/^(?:she|he|they) (?:ignored me|didn't reply(?: to me)?|did not reply(?: to me)?|didn't talk to me|left without saying hi|didn't say hi|(?:was|were) laughing with (?:other people|someone else|others))$/.test(s))return 'social_people';
  }
  if(topic==='fun'||topic==='story'||topic==='news'){
    if(/^(?:that was|it was|that's|this is) (?:so |really |very )?(?:funny|hilarious|ridiculous)$/.test(s)||/^(?:lmaoo*|lol+|haha+h*)$/.test(s))return 'social_amused';
  }
  if(/^(?:go on|tell me more|what else|and then|keep talking)$/.test(s)){
    if(topic==='people')return 'social_people_more';
    if(topic==='hard'||topic==='work')return 'social_hard_more';
    if(topic==='news')return 'social_news_more';
    if(topic==='repair')return 'social_repair_more';
    if(s==='and then'&&topic==='story')return 'social_story_more';
    return 'social_go_on';
  }
  return null;
}
