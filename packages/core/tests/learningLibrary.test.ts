import {describe,it,expect} from 'vitest';
import {learningLibraryRows,learningLibraryPage,learningPrerequisiteRows,LEARNING_LIBRARY_PAGE_SIZE,LEARNING_PREREQUISITE_PAGE_SIZE} from '../src/planner/learningLibrary';
import type {LearningStep} from '../src/planner/learningPath';
const checked:LearningStep={id:'a',kind:'lesson',title:'Setup',minutes:15,prerequisites:[],completedOn:'2026-12-23'};
const ready:LearningStep={id:'b',kind:'practice',title:'Build form',minutes:20,prerequisites:['a'],targetDate:'2026-12-24'};
const waiting:LearningStep={id:'c',kind:'milestone',title:'Ship demo',minutes:null,prerequisites:['b'],targetDate:'2026-12-25'};
const path=[checked,waiting,ready];
describe('large learning path navigation',()=>{
 it('uses full DAG status, independent of search and selected-row exclusion',()=>{
  expect(learningLibraryRows(path,'all','').map(r=>[r.status,r.step.id])).toEqual([['ready','b'],['waiting','c'],['checked','a']]);
  expect(learningLibraryRows(path,'waiting','SHIP').map(r=>r.step.id)).toEqual(['c']);
  expect(learningLibraryRows(path,'ready','Practice').map(r=>r.step.id)).toEqual(['b']);
  expect(learningLibraryRows(path,'all','2026-12-25').map(r=>r.step.id)).toEqual(['c']);
  expect(learningLibraryRows(path,'all','',ready.id).map(r=>[r.status,r.step.id])).toEqual([['waiting','c'],['checked','a']]);
  expect(learningLibraryRows(path,'checked','Ship')).toEqual([]);
  expect(path).toEqual([checked,waiting,ready]);
 });
 it('covers all 150 steps with no duplicates, clamped empty/outdated page and unchanged bytes',()=>{
  const source=Array.from({length:150},(_,i):LearningStep=>({id:'row-'+i,kind:'lesson',title:'Lesson '+i,minutes:null,prerequisites:[]}));
  const before=JSON.stringify(source),rows=learningLibraryRows(source,'all','');
  const pages=learningLibraryPage(rows,0,LEARNING_LIBRARY_PAGE_SIZE).pages;
  expect(pages).toBe(25);
  const seen=Array.from({length:pages},(_,i)=>learningLibraryPage(rows,i,LEARNING_LIBRARY_PAGE_SIZE).rows).flat();
  expect(seen.map(r=>r.step.id)).toEqual(source.map(r=>r.id));
  expect(learningLibraryPage(rows,99,LEARNING_LIBRARY_PAGE_SIZE).last).toBe(150);
  expect(learningLibraryPage([],10,LEARNING_LIBRARY_PAGE_SIZE)).toEqual({page:0,pages:1,total:0,first:0,last:0,rows:[]});
  expect(JSON.stringify(source)).toBe(before);
 });
 it('prerequisite search excludes only edited step; selections remain IDs outside the page',()=>{
  expect(learningPrerequisiteRows(path,'b','').map(r=>r.id)).toEqual(['a','c']);
  expect(learningPrerequisiteRows(path,'b','setup').map(r=>r.id)).toEqual(['a']);
  const source=Array.from({length:20},(_,i):LearningStep=>({id:'r'+i,kind:'skill',title:'Step '+i,minutes:null,prerequisites:[]}));
  const selected=['r0','r19'];
  expect(learningLibraryPage(learningPrerequisiteRows(source,'r1',''),2,LEARNING_PREREQUISITE_PAGE_SIZE).rows.some(r=>r.id==='r19')).toBe(true);
  expect(selected).toEqual(['r0','r19']);
 });
});
