import {describe,expect,it} from 'vitest';
import {parseChatLearningRoadmap,chatLearningRoadmapMatches,verifyChatLearningRoadmapSeed,type ProjectCard,type ChatLearningRoadmapSeed} from '../src';
const owner='owner',day='2026-12-24',zone='Asia/Karachi',text='Lesson: Collections for 25 min; Practice: Build a list; Milestone: Ship demo';
const card:ProjectCard={id:'a',title:'Kotlin course',kind:'project',dueDate:'2027-01-30',nextStep:'Practice',progress:[]};
describe('explicit X learning roadmap request',()=>{
 it('captures the exact project and authored type, duration and source text',()=>{
  expect(parseChatLearningRoadmap('Add learning steps to Kotlin course: '+text)).toEqual({kind:'review',request:{title:'Kotlin course',text,rows:[{kind:'lesson',title:'Collections',minutes:25},{kind:'practice',title:'Build a list',minutes:null},{kind:'milestone',title:'Ship demo',minutes:null}]}});
  expect(parseChatLearningRoadmap('Please draft a learning roadmap for "Course: Kotlin": '+text)).toMatchObject({kind:'review',request:{title:'Course: Kotlin'}});
 });
 it('clarifies incomplete or invalid commands and does not intercept unrelated chat',()=>{
  for(const message of ['Add learning steps','Add learning steps to Kotlin course: Learn collections','Draft learning roadmap for Kotlin course: Lesson: A; Lesson: A'])expect(parseChatLearningRoadmap(message)).toMatchObject({kind:'clarify'});
  for(const message of ['Add a task','What should I learn next?','Add project Kotlin course'])expect(parseChatLearningRoadmap(message)).toBeNull();
 });
 it('returns all exact active projects without choosing fuzzy, completed, exam or duplicated IDs',()=>{
  expect(chatLearningRoadmapMatches([card,{...card,id:'b',title:' KOTLIN  COURSE '},{...card,id:'c',completed:true},{...card,id:'d',kind:'exam'},{...card,id:'e',title:'Kotlin practice'}],'Kotlin course').map(c=>c.id)).toEqual(['a','b']);
  expect(chatLearningRoadmapMatches([card,{...card,title:'Other'}],'Kotlin course')).toEqual([]);
 });
 it('verifies an exact original local card and calendar before prefilling text',()=>{
  const seed:ChatLearningRoadmapSeed={owner,day,zone,original:card,text};
  expect(verifyChatLearningRoadmapSeed(seed,owner,day,zone,[card])).toBe(text);
  for(const bad of [{...seed,owner:'other'},{...seed,day:'2026-12-23'},{...seed,zone:'UTC'},{...seed,text:'Lesson: A'},{...seed,original:{...card,nextStep:'Changed'}}])expect(verifyChatLearningRoadmapSeed(bad,owner,day,zone,[card])).toBeNull();
  expect(verifyChatLearningRoadmapSeed(seed,owner,day,zone,[card,card])).toBeNull();
 });
});
