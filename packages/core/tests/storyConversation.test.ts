import {describe,it,expect} from 'vitest';
import {conversationIntent,conversationalReply,currentSocialTopic,makeSocialSeed,storyReplyIntent,socialReplyIntent,mergeChatVoiceHistory,interpretPlannerMessage,SOCIAL_TURN_MS} from '../src';
const scope={owner:'fictional-owner',day:'2026-12-23',zone:'Asia/Karachi'},now=1766480000000;
describe('user-led story: bounded authored cues, not planner or invented understanding',()=>{
 it('recognizes explicit invitations but not general talk or combined requests',()=>{
  for(const text of ['Can I tell you a story?','I wanna tell you a story','Wanna hear my story?','I have a story to tell you','I want to tell you a story'])expect(conversationIntent(text),text).toBe('story_invite');
  expect(conversationIntent('Can we talk?')).toBe('small_talk');
  expect(conversationIntent('Can I tell you a story and add a task?')).toBeNull();
 });
 it('follows a multi-turn story with explicit cues, never retaining its text, and gives an honest feedback boundary',()=>{
  const turns=[
    ["Don't be surprised, okay",'story_ready'],
    ['Once there was a guy who lived in a little village','story_setup'],
    ['He walked into the forest to find an old clock','story_continue'],
    ['And then suddenly a tiny clockmaker appeared','story_twist'],
    ['Are you even hearing my story?','story_presence'],
    ['Then he asked him whether the clock was real','story_continue'],
    ['Go on','story_handoff'],
    ['And he took it home happily. The end.','story_end'],
    ["You didn't laugh",'story_feedback'],
  ] as const;
  const recent:string[]=[conversationalReply('story_invite',[])];let seed=makeSocialSeed('story_invite',recent[0],scope,now);
  for(const [index,[message,expected]] of turns.entries()){
   const topic=currentSocialTopic(seed,scope,now+index+1,{from:'x',text:recent.at(-1)!});
   expect(storyReplyIntent(message,topic),message).toBe(expected);
   const reply=conversationalReply(expected,recent,{trust:80,intensity:3});
   expect(reply).not.toMatch(/agenda|reward|coins|clockmaker|forest|village/i);
   if(expected==='story_feedback')expect(reply).toMatch(/offline|pretend/i);
   seed=makeSocialSeed(expected,reply,scope,now+index+1);if(seed){expect(Object.keys(seed).sort()).toEqual(['day','line','openedAt','owner','topic','zone']);expect(seed.line).toBe(reply);expect(JSON.stringify(seed)).not.toMatch(/clockmaker|forest|village/);}
   recent.push(reply);
  }
  expect(seed).toBeNull();expect(new Set(recent).size).toBe(recent.length);
  expect(mergeChatVoiceHistory(['A private fictional story'],recent)).toEqual(recent);
 });
 it('does not infer a story from generic text, a prior social conversation or a closed story',()=>{
  for(const topic of [null,'day','story','tale-ended'] as const)expect(storyReplyIntent('Then he went home',topic)).toBeNull();
  expect(storyReplyIntent('what do you think of the story?',null)).toBeNull();
  expect(storyReplyIntent('the end of the lesson was good','tale')).toBeNull();
  expect(storyReplyIntent('one day he discovered it','tale')).toBe('story_setup');
  expect(storyReplyIntent('Okay, so he went to a house','tale')).toBe('story_continue');
  expect(storyReplyIntent('I went to an old railway station','tale')).toBe('story_continue');
  expect(storyReplyIntent('There was a farmer near the village','tale')).toBe('story_setup');
  expect(storyReplyIntent('Then he '+('walked past a house. '.repeat(20)),'tale')).toBe('story_continue');
  expect(storyReplyIntent('Then he '+('a'.repeat(1500)),'tale')).toBeNull();
  expect(socialReplyIntent('Not right now','tale')).toBe('social_decline');
  expect(storyReplyIntent('Forget it','tale')).toBe('social_decline');
 });
 it('rejects safety, action and mixed-command messages, including ambiguous yes/no, before narrative response',()=>{
  for(const text of ['yes','no','confirm','sure','Add: Read notes','move my task to tomorrow','Then he told me to go. Add a task: Read notes','Then he left; remind me at 7','Then she left and add a task','I need to read to the end','Then I want to hurt myself','Then he left\nRemind me at 7','He left and also cancel the alarm','Then add a task: Read','After that please remind me at 8','Then I need to read','Then he left. I need to finish another task'])expect(storyReplyIntent(text,'tale'),text).toBeNull();
  expect(interpretPlannerMessage('Add: Read notes').kind).toBe('draft');
 });
 it('closes on account/calendar/route/expiry or a different response and does not restart from ended text',()=>{
  const line=conversationalReply('story_invite',[]),seed=makeSocialSeed('story_invite',line,scope,now),last={from:'x',text:line};
  for(const s of [{...scope,owner:'other'},{...scope,day:'2026-12-24'},{...scope,zone:'UTC'}])expect(currentSocialTopic(seed,s,now,last)).toBeNull();
  expect(currentSocialTopic(seed,scope,now+SOCIAL_TURN_MS+1,last)).toBeNull();
  expect(currentSocialTopic(seed,scope,now,{from:'x',text:'Other answer'})).toBeNull();
  const end=conversationalReply('story_end',[]),ended=makeSocialSeed('story_end',end,scope,now);
  expect(currentSocialTopic(ended,scope,now,{from:'x',text:end})).toBe('tale-ended');
  expect(makeSocialSeed('story_feedback',conversationalReply('story_feedback',[]),scope,now)).toBeNull();
 });
 it('has varied short voice banks independent from task nag intensity',()=>{
  for(const intent of ['story_invite','story_ready','story_setup','story_continue','story_twist','story_presence','story_handoff','story_end','story_feedback'] as const){
   const seen:string[]=[];for(let i=0;i<3;i++)seen.push(conversationalReply(intent,seen,{trust:80,intensity:3}));
   expect(new Set(seen).size).toBe(3);
   expect(conversationalReply(intent,[],{trust:80,intensity:3})).toBe(conversationalReply(intent,[],{trust:80,intensity:1}));
  }
 });
});
