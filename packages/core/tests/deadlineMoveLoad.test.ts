import {describe,it,expect} from 'vitest';
import {deadlineMoveLoad} from '../src/planner/deadlineMoveLoad';
import {reviewDeadlineMoves,type ProjectCard} from '../src/planner/projects';
const a:ProjectCard={id:'a',title:'Exam A',kind:'exam',dueDate:'2026-12-31',nextStep:'',progress:[],studyPlan:{targetMinutes:90,sessions:[{id:'move',day:'2026-12-29',minutes:30,topic:'Arrays',complete:false},{id:'existing',day:'2026-12-24',minutes:20,topic:'Stacks',complete:false},{id:'done',day:'2026-12-24',minutes:50,topic:'Done',complete:true}]}};
const b:ProjectCard={id:'b',title:'Exam B',kind:'exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[{id:'move',day:'2026-12-24',minutes:60,topic:'Networks',complete:false,onAgenda:false}]}};
const c:ProjectCard={id:'c',title:'Other project',kind:'project',dueDate:'2026-12-26',nextStep:'',progress:[]};
const d={...b,id:'d',completed:true};
const e={...b,id:'e',archived:{day:'2026-12-23',zone:'UTC'}};
const review=reviewDeadlineMoves(a,{...a,dueDate:'2026-12-26'},{move:'2026-12-24'},'2026-12-23');
if('error'in review)throw Error(review.error);
const next=review.card;
describe('exact study-only deadline move load',()=>{
 it('shows all unfinished study including non-Agenda blocks, other deadlines and the new exam date even without moved study',()=>{
  expect(deadlineMoveLoad([a,b,c,d,e],a,next)?.days).toEqual([
   {day:'2026-12-24',existingMinutes:80,movingMinutes:30,existingCount:2,movingCount:1,examDay:false,otherDeadlines:[{id:'b',title:'Exam B',kind:'exam'}]},
   {day:'2026-12-26',existingMinutes:0,movingMinutes:0,existingCount:0,movingCount:0,examDay:true,otherDeadlines:[{id:'c',title:'Other project',kind:'project'}]}]);
 });
 it('detects altered destination evidence even when minutes are unchanged',()=>{
  const original=deadlineMoveLoad([a,b,c],a,next)!;
  const changed={...b,studyPlan:{...b.studyPlan!,sessions:b.studyPlan!.sessions.map(s=>({...s,topic:'Other topic'}))}};
  expect(deadlineMoveLoad([a,changed,c],a,next)?.fingerprint).not.toBe(original.fingerprint);
  expect(deadlineMoveLoad([c,b,a],a,next)).toEqual(original);
  expect(deadlineMoveLoad([a,b,{...c,dueDate:'2026-12-25'}],a,next)?.fingerprint).not.toBe(original.fingerprint);
 });
 it('refuses duplicate cards or a different reviewed source',()=>{
  expect(deadlineMoveLoad([a,a,b],a,next)).toBeNull();
  expect(deadlineMoveLoad([{...a,nextStep:'Peer edit'},b],a,next)).toBeNull();
 });
});
