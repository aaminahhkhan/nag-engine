import {chatVoiceBank,type CasualIntent} from './chatVoiceBank';
import {detectChatSupport} from './chatSupport';

/** A short-lived conversational turn, not memory or a pending planner action.
 * No user text, saved history, inferred fact, date request or action is stored.
 * Only the immediately preceding authored response may enable short replies.
 */
export type SocialContext='day'|'story'|'news'|'hard'|'people'|'work'|'repair'|'fun'|'tale'|'tale-ended';
export type SocialReplyIntent=
  'social_day_good'|'social_day_hard'|'social_day_plain'|'social_achievement'|
  'social_setback'|'social_people'|'social_miss'|'social_busy'|'social_amused'|
  'social_excluded'|'social_jealous'|'social_friend_worry'|'social_boundaries'|'social_people_advice'|
  'social_decline'|'social_go_on'|'social_people_more'|'social_hard_more'|'social_news_more'|'social_repair_more'|'social_story_more'|'story_ready'|'story_setup'|'story_continue'|'story_twist'|'story_presence'|'story_handoff'|'story_end'|'story_feedback';
export const SOCIAL_TURN_MS=10*60_000;
export type SocialScope={owner:string;day:string;zone:string};
export type SocialSeed=SocialScope&{topic:SocialContext;line:string;openedAt:number};
const contexts:Partial<Record<CasualIntent,SocialContext>>={
  story_invite:'tale',story_ready:'tale',story_setup:'tale',story_continue:'tale',story_twist:'tale',story_presence:'tale',story_handoff:'tale',story_end:'tale-ended',
  greeting:'day',ask_x:'day',small_talk:'story',presence:'story',good_news:'news',setback:'hard',
  tired:'hard',low_mood:'hard',annoyed:'repair',attention_repair:'repair',frustrated:'repair',confused:'repair',stuck:'work',
  bored:'fun',joke:'fun',social_day_good:'day',social_day_hard:'hard',social_day_plain:'day',
  social_achievement:'news',social_setback:'hard',social_people:'people',social_miss:'people',
  social_excluded:'people',social_jealous:'people',social_friend_worry:'people',social_boundaries:'people',social_people_advice:'people',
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
/** Explicit story cues need the live authored invitation and never become
 * a planner operation. Recognize narrative turns, not their full meaning.
 * Avoid swallowing direct user commands, bare confirmations or safety cues.
 * Nothing from the tale is stored in the social seed. */
export function storyReplyIntent(text:string,topic:SocialContext|null):SocialReplyIntent|null{
 if((topic!=='tale'&&topic!=='tale-ended')||text.length>1500||/[;\n]/.test(text)||detectChatSupport(text))return null;
 const s=normalize(text).replace(/^(?:okay|ok|well|right),?\s+/,'');
 if(!s)return null;
 // Exact social decline is not a directive to forget a saved memory.
 if(topic==='tale'&&/^(?:not right now|not really|no thanks|maybe later|another time|i (?:don't|dont|do not) (?:want to talk(?: about it)?|feel like talking)|i'd rather not say|i would rather not say|forget it|never mind|nevermind)$/.test(s))return 'social_decline';
 // A narrative conjunction may also introduce an actual user request. Do
 // not absorb that request as a tale or imply that it has been handled.
 if(/(?:^|[.!?]\s*|,\s*|\b(?:and|also)\s+)(?:(?:then|now|after that|also|and)\s+)*(?:please )?(?:add|create|delete|archive|move|reschedule|complete|mark|undo|cancel|set|save|remind|remember|forget|plan|open|i (?:need|have|want|must|should) to|what (?:should|can|do) i)\b/i.test(s))return null;
 if(topic==='tale-ended'){
  return /^(?:(?:was|is) (?:it|that) funny|did you (?:like|enjoy|get) (?:it|that|the story)|what do you think(?: of (?:it|the story))?|(?:you(?:'re| are) not|you didn't|you did not) (?:laugh|laughing|impressed)|that was fake|you don't find (?:it|that) funny|you(?:'re| are) not (?:even )?impressed(?: or (?:like )?laughing at it)?)$/.test(s)?'story_feedback':null;
 }
 if(/^(?:don'?t be surprised(?:,? okay)?|promise not to laugh|wait|hang on|hold on|there is more(?: to the story)?|there's more(?: to the story)?|but (?:wait|there is more|there's more))$/.test(s))return 'story_ready';
 if(/^(?:are you (?:(?:even|still) )?(?:listening|hearing me|there)|you (?:hearing|listening)(?: me)?|hello|you there|are you hearing my story|are you even hearing my story|you aren't listening|you are not listening)$/.test(s))return 'story_presence';
 if(/^(?:go on|tell me more|keep talking)$/.test(s))return 'story_handoff';
 if(/^(?:the end|that'?s (?:the end|all(?: of it)?)|and that'?s (?:the end|all)|i'?m done (?:telling it|with the story))$/.test(s)||/(?:[.!?,]\s*|\s+and\s+|\s+)the end$/.test(s))return 'story_end';
 if(/^(?:once upon a time|once there (?:was|were)|there (?:was|were) (?:a|an|this|two|three|some)\b|one day|it (?:all )?started|so there (?:was|were))\b/.test(s))return 'story_setup';
 if(/^(?:(?:and |but |then |so )?suddenly\b|(?:and |but |then |so )?out of nowhere\b|(?:and |but |then |so )?to (?:his|her|their|everyone's) surprise\b)/.test(s)||/^(?:and |then |but |so ).{1,100}\bsuddenly\b/.test(s))return 'story_twist';
 if(/^(?:and then|then|after that|afterwards|later|meanwhile|the next (?:day|morning|night)|so (?:he|she|they|the |it)|and (?:he|she|they|the |it)|but (?:he|she|they|the |it)|when (?:he|she|they|the |it)|he |she |they |(?:this|that) (?:guy|person|man|woman|girl|boy)\b|i (?:was|went|saw|heard|met|walked|found)\b|we (?:were|went|saw|heard|met|walked|found)\b|the (?:man|woman|boy|girl|guy|person|friend|king|queen|farmer|genie)\b)(?:\s|\b)/.test(s))return 'story_continue';
 return null;
}
/** No broad sentiment guess, arbitrary story parsing, or generic yes/no.
 * Explicit whole social statements can stand alone. Short references are
 * interpreted only in a live conversation, after all planner commands.
 */
export function socialReplyIntent(text:string,topic:SocialContext|null):SocialReplyIntent|null{
  const story=storyReplyIntent(text,topic);if(story)return story;
  if(text.length>180||/[;\n]/.test(text)||detectChatSupport(text))return null;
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
  // Whole utterances, no inferred jealousy or intent from another person's
  // behavior. Explicit relational feelings stand alone; an advice request
  // needs the immediately preceding people-context reply.
  if(/^(?:i (?:feel|felt)|i'm|im|i am) (?:really |so |very |a bit )?(?:left out|excluded|like an outsider)(?: today| right now)?$/.test(s)
    ||/^i feel like (?:i don'?t belong|nobody includes me|everyone leaves me out)$/.test(s))return 'social_excluded';
  if(/^(?:i (?:feel|felt|get)|i'm|im|i am) (?:really |so |very |a bit )?jealous(?: today| right now)?$/.test(s)
    ||/^i feel (?:bad|guilty) (?:for|about) (?:being|feeling) jealous$/.test(s))return 'social_jealous';
  if(/^i (?:worry about|fear|am afraid of) losing (?:my (?:best )?friend|someone close to me)$/.test(s)
    ||/^(?:i'm|im|i am) (?:scared|afraid|worried) (?:of|about) losing (?:my (?:best )?friend|someone close to me)$/.test(s)
    ||/^i (?:worry|am worried) (?:that )?my (?:best )?friend will leave$/.test(s))return 'social_friend_worry';
  if(/^i (?:need|want) (?:some |a little )?(?:space|distance) from my (?:best )?friend$/.test(s)
    ||/^i don'?t want to (?:take it out on|hurt|upset) my (?:best )?friend$/.test(s))return 'social_boundaries';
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
    if(topic==='people'&&/^i (?:feel|felt) jealous when (?:she|he|they) (?:talks?|laughs?|spends? time) with (?:other people|others|someone else)$/.test(s))return 'social_jealous';
    if(topic==='people'&&(/^i (?:need|want) (?:some |a little )?(?:space|distance) from (?:her|him|them)$/.test(s)
      ||/^i don'?t want to (?:take it out on|hurt|upset) (?:her|him|them)$/.test(s)))return 'social_boundaries';
    if(topic==='people'&&/^i(?:'m| am) (?:scared|worried|afraid) (?:of|about) losing (?:her|him|them)$/.test(s))return 'social_friend_worry';
    if(/^(?:she|he|they) (?:ignored me|didn't reply(?: to me)?|did not reply(?: to me)?|didn't talk to me|left without saying hi|didn't say hi|(?:was|were) laughing with (?:other people|someone else|others))$/.test(s))return 'social_people';
  }
  if(topic==='people'&&/^(?:how (?:can|do|should) i (?:handle|deal with) (?:this|that|it)|what can i do about (?:this|that|it)|can you give me some advice)$/.test(s))return 'social_people_advice';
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
