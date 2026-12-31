import {describe,it,expect} from 'vitest';
import {parseChatAchievementMemory,isPrivateAchievementMemoryText,isAIWrappedAchievementMemory} from '../src/planner/chatAchievementMemory';
describe('explicit private written achievement intents',()=>{
 it('opens the existing library or scopes an exact private search',()=>{
  expect(parseChatAchievementMemory('Show my written memories?')).toEqual({kind:'open'});
  expect(parseChatAchievementMemory('Find written memory: my demo')).toEqual({kind:'search',term:'my demo'});
  expect(parseChatAchievementMemory('Find written memory:')).toEqual({kind:'clarify'});
  expect(parseChatAchievementMemory('Open my written memories and send them')).toEqual({kind:'clarify'});
 });
 it('only pre-fills authored content, with a user-chosen title',()=>{
  expect(parseChatAchievementMemory('Keep a written memory: Demo | It worked')).toEqual({kind:'draft',draft:{title:'Demo',note:'It worked'}});
  expect(parseChatAchievementMemory('Keep this achievement: It worked')).toEqual({kind:'draft',draft:{title:'',note:'It worked'}});
  expect(parseChatAchievementMemory('Write a written memory')).toEqual({kind:'draft',draft:{title:'',note:''}});
  expect(parseChatAchievementMemory('Keep a written memory: Demo |')).toEqual({kind:'clarify'});
  expect(parseChatAchievementMemory('Keep a written memory: '+ 'x'.repeat(81)+' | note')).toEqual({kind:'clarify'});
  expect(parseChatAchievementMemory('Keep this achievement: '+ 'a'.repeat(501))).toEqual({kind:'clarify'});
  expect(parseChatAchievementMemory('Keep a written memory: Title | note | more')).toEqual({kind:'clarify'});
 });
 it('separates casual/report/task/ordinary memory and photo proof',()=>{
  for(const x of ['I finished project Portfolio','Mark written memory task done','I finally passed!','Remember that I passed','Show my memories','Save achievement photo','Add: Write a memory','Explain with local AI: Keep a written memory: note'])expect(parseChatAchievementMemory(x)).toBeNull();
 });
 it('redacts incomplete, malformed, and wrapped commands from saved chat',()=>{
  for(const x of ['Keep a written memory:','Keep this achievement: private','Find written memory: private','Show my written memories','Talk with local AI: Keep a written memory: private','Explain with local AI: Find written memory: private','Quiz me with local AI: Keep this achievement: private'])expect(isPrivateAchievementMemoryText(x)).toBe(true);
  expect(isAIWrappedAchievementMemory('Talk with local AI: Keep this achievement: private')).toBe(true);
  expect(isAIWrappedAchievementMemory('Keep this achievement: private')).toBe(false);
  expect(isPrivateAchievementMemoryText('Add task: Save a written memory')).toBe(false);
 });
});
