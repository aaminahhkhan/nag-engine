import {describe,expect,it} from 'vitest';
import {parseLearningRead,learningReadMatches,type ProjectCard} from '../src';
const card=(id:string,dueDate='2027-01-01',extra={})=>({id,title:'Kotlin course',kind:'project',dueDate,completed:false,...extra} as ProjectCard);
describe('named learning read',()=>{
 it('only takes explicit exact read requests',()=>{
  expect(parseLearningRead('Show my learning progress for Kotlin course')).toEqual({title:'Kotlin course'});
  expect(parseLearningRead('What should I learn next for "Kotlin course"?')).toEqual({title:'Kotlin course'});
  expect(parseLearningRead('Open learning path for')).toBe('clarify');
  expect(parseLearningRead('Show my learning path for "Kotlin" tomorrow')).toBe('clarify');
  expect(parseLearningRead('Show my learning progress')).toBeNull();
  expect(parseLearningRead('Plan my next learning step for Kotlin course tomorrow')).toBeNull();
 });
 it('includes empty exact matches and never guesses archived, duplicate or future completion',()=>{
  const req={title:'kotlin COURSE'},today='2026-12-23';
  expect(learningReadMatches([card('a'),card('b','2027-01-02'),card('c','2027-01-03',{archived:true}),card('d','2027-01-04',{title:'Kotlin course extra'})],req,today)?.map(c=>c.id)).toEqual(['a','b']);
  expect(learningReadMatches([card('a'),card('b')],req,today)).toBeNull();
  expect(learningReadMatches([card('a'),card('a','2027-01-02')],req,today)).toBeNull();
  expect(learningReadMatches([card('a','2027-01-01',{learningPath:[{id:'s',title:'Practice',kind:'practice',minutes:20,prerequisites:[],completedOn:'2026-12-24'}]})],req,today)).toBeNull();
  expect(learningReadMatches([card('a','2027-01-01',{completed:true})],req,today)).toEqual([]);
 });
});
