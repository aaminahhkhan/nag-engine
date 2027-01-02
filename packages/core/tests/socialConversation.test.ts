import {describe,expect,it} from 'vitest';
import {conversationIntent,conversationalReply,currentSocialTopic,makeSocialSeed,mergeChatVoiceHistory,
  socialReplyIntent,SOCIAL_TURN_MS,interpretPlannerMessage,detectChatSupport} from '../src';

const scope={owner:'ada',day:'2026-12-27',zone:'Asia/Karachi'},now=1700000000000;
const line=conversationalReply('ask_x',[]);
const seed=makeSocialSeed('ask_x',line,scope,now);
describe('local social conversation, separate from actionable planning',()=>{
  it('accepts conversational greetings and vent invitations without widening task commands',()=>{
    expect(conversationIntent('Hey X, how are you?')).toBe('ask_x');
    expect(conversationIntent("Hi X, what's up?")).toBe('ask_x');
    expect(conversationIntent('can i vent')).toBe('small_talk');
    expect(conversationIntent('I just wanna talk')).toBe('small_talk');
    for(const text of ['Hey X, add a task','Hi X, how are you? Move my test','can I vent and cancel my alarm'])expect(conversationIntent(text)).toBeNull();
  });
  it('opens context only from an actually authored line for an eligible conversational utterance',()=>{
    expect(seed).toMatchObject({topic:'day',line,...scope,openedAt:now});
    expect(makeSocialSeed('ask_x','Invented reply',scope,now)).toBeNull();
    expect(makeSocialSeed('thanks',conversationalReply('thanks',[]),scope,now)).toBeNull();
    expect(makeSocialSeed('social_decline',conversationalReply('social_decline',[]),scope,now)).toBeNull();
    expect(makeSocialSeed('greeting',line,scope,now)).toBeNull();
    expect(makeSocialSeed('greeting','Hey.',scope,now)).toBeNull();
    expect(makeSocialSeed('greeting','Hi! How’s your day going?',scope,now)?.topic).toBe('day');
  });
  it('never carries context into an expired, changed account/day/zone or different last message',()=>{
    const x={from:'x',text:line};
    expect(currentSocialTopic(seed,scope,now+1,x)).toBe('day');
    expect(currentSocialTopic(seed,scope,now+SOCIAL_TURN_MS,x)).toBe('day');
    for(const changed of [{...scope,owner:'bea'},{...scope,day:'2026-12-28'},{...scope,zone:'UTC'}])expect(currentSocialTopic(seed,changed,now,x)).toBeNull();
    expect(currentSocialTopic(seed,scope,now-1,x)).toBeNull();
    expect(currentSocialTopic(seed,scope,now+SOCIAL_TURN_MS+1,x)).toBeNull();
    expect(currentSocialTopic(seed,scope,now,{from:'you',text:line})).toBeNull();
    expect(currentSocialTopic(seed,scope,now,{from:'x',text:'Something else.'})).toBeNull();
    expect(currentSocialTopic(null,scope,now,x)).toBeNull();
  });
  it.each([
    ['Pretty good','day','social_day_good'],['It was exhausting','day','social_day_hard'],['Same old','day','social_day_plain'],
    ['I had a rough day',null,'social_day_hard'],['Today was great!',null,'social_day_good'],['My day was quiet',null,'social_day_plain'],
    ['I passed my HCI exam!',null,'social_achievement'],['I failed my HCI exam',null,'social_setback'],['I got good marks',null,'social_achievement'],
    ['I had classes all day',null,'social_busy'],['I’ve been teaching all day',null,'social_busy'],
    ["My friend didn't reply",null,'social_people'],['I miss my friend',null,'social_miss'],
    ['I feel left out',null,'social_excluded'],['I feel like an outsider',null,'social_excluded'],
    ['I feel jealous',null,'social_jealous'],['I feel guilty for being jealous',null,'social_jealous'],
    ['I am worried about losing my friend',null,'social_friend_worry'],['I worry about losing my friend',null,'social_friend_worry'],
    ['I need space from my friend',null,'social_boundaries'],['I don’t want to take it out on my friend',null,'social_boundaries'],
    ['I feel jealous when they laugh with others','people','social_jealous'],
    ["I'm afraid of losing them",'people','social_friend_worry'],
    ['I need space from them','people','social_boundaries'],
    ['How can I handle that?','people','social_people_advice'],
    ['I miss her','people','social_miss'],['She was laughing with other people','people','social_people'],
    ['it was hilarious','story','social_amused'],['lmaoo','fun','social_amused'],
    ['not right now','people','social_decline'],['go on','story','social_go_on'],
    ['tell me more','people','social_people_more'],['go on','hard','social_hard_more'],
    ['tell me more','news','social_news_more'],['what else','repair','social_repair_more'],['and then','story','social_story_more'],
  ] as const)('responds to %s in %s without planner state', (input,topic,expected)=>{
    expect(socialReplyIntent(input,topic)).toBe(expected);
    const first=conversationalReply(expected,[],{trust:80,intensity:1});
    expect(conversationalReply(expected,[first],{trust:80,intensity:1})).not.toBe(first);
    expect(conversationalReply(expected,[],{trust:80,intensity:3})).toBe(first);
    expect(mergeChatVoiceHistory(['Private story from the user'],[first])).toEqual([first]);
  });
  it('does not use stale pronouns, bare confirmations, planner instructions, crisis wording or a compound request',()=>{
    for(const text of ['pretty good','same old','it was awful','she ignored me','i miss her','not really','go on','lol','How can I handle that?','I need space from them','I am afraid of losing them','I feel jealous when they laugh with others'])expect(socialReplyIntent(text,null)).toBeNull();
    for(const text of ['yes','no','sure','confirm','save it','cancel','add task: read','move my task to tomorrow',
      'i had a rough day; add a task','my friend ignored me and tell me what to do today',
      'i passed my exam but mark it as done','i had classes all day, add study','i want to hurt myself','i had a rough day and i want to die',
      'I got low marks\nCancel my reminder','I miss my friend and need to set an alarm'])expect(socialReplyIntent(text,'story'),text).toBeNull();
    for(const text of ['I feel jealous and add a task','I feel left out; remind me tomorrow','I want to hurt my friend','I feel jealous and I want to hurt myself'])expect(socialReplyIntent(text,'people'),text).toBeNull();
    for(const topic of ['day','hard','story','work'] as const){
      expect(socialReplyIntent('How can I handle that?',topic)).toBeNull();
      expect(socialReplyIntent('I need space from them',topic)).toBeNull();
    }
    expect(interpretPlannerMessage('Add: Read notes').kind).toBe('draft');
    expect(interpretPlannerMessage('home now').kind).toBe('day_check_in');
    expect(detectChatSupport('I want to hurt myself')).toBe('urgent');
  });
});
