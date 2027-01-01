import {describe,it,expect} from 'vitest';
import {roadmapDeadlineRows,reviewRoadmapDeadline,learningTargetLabel,type LearningStep,type ProjectCard,type ProjectInput,type RoadmapDeadlineChoice} from '../src';
const today='2026-12-23',original='2027-01-10',earlier='2026-12-25';
const step=(id:string,title:string,targetDate?:string,prerequisites:string[]=[],completedOn?:string):LearningStep=>({id,title,kind:'practice',minutes:20,prerequisites,...(targetDate?{targetDate}:{}),...(completedOn?{completedOn}:{})});
const card:ProjectCard={id:'teach',kind:'project',title:'Teaching handbook',dueDate:original,nextStep:'Review material',important:true,checkInOn:'2026-12-24',progress:[{id:'p',date:today,note:'Original work'}],learningPath:[
 step('done','Already checked','2026-12-30',[],today),step('safe','Before new deadline','2026-12-24'),step('answers','Check answers','2026-12-27',['safe']),step('print','Print handbook','2027-01-02',['answers']),step('undated','Optional reading')
]};
const value:ProjectInput={title:card.title,kind:'project',dueDate:earlier,nextStep:card.nextStep,important:true,checkInOn:card.checkInOn};
const keep:Record<string,RoadmapDeadlineChoice>={answers:{kind:'keep'},print:{kind:'keep'}};
describe('exact project deadline with displaced personal roadmap targets',()=>{
 it('lists open affected targets only, preserves a previously displaced row when tightened again',()=>{
  expect(roadmapDeadlineRows(card,earlier,today)?.map(r=>r.step.id)).toEqual(['answers','print']);
  expect(roadmapDeadlineRows(card,original,today)).toEqual([]);
  expect(roadmapDeadlineRows(card,'2027-01-12',today)).toEqual([]);
  expect(roadmapDeadlineRows(card,'',today)).toEqual([]);
  expect(roadmapDeadlineRows({...card,dueDate:'2026-12-29'},earlier,today)?.map(r=>[r.step.id,r.alreadyBeyond])).toEqual([['answers',false],['print',true]]);
  expect(roadmapDeadlineRows({...card,dueDate:''},earlier,today)?.map(r=>r.step.id)).toEqual(['answers','print']);
  expect(roadmapDeadlineRows({...card,completed:true},earlier,today)).toEqual([]);
  expect(roadmapDeadlineRows({...card,archived:{day:today,zone:'UTC'}},earlier,today)).toEqual([]);
 });
 it('explicit keep preserves all authored target and history bytes with conflict labels',()=>{
  const before=JSON.stringify(card);
  const result=reviewRoadmapDeadline(card,value,keep,today);if('error'in result)throw Error(result.error);
  expect(result).toEqual({card:{...card,dueDate:earlier},moved:0,kept:2});
  expect(learningTargetLabel(result.card.learningPath![2],result.card,today)).toContain('After project deadline');
  expect(JSON.stringify(card)).toBe(before);
 });
 it('moves exactly reviewed choices preserving every other row, prerequisite, card field and completed history',()=>{
  const result=reviewRoadmapDeadline(card,value,{answers:{kind:'move',day:'2026-12-24'},print:{kind:'move',day:'2026-12-25'}},today);
  if('error'in result)throw Error(result.error);
  expect(result.moved).toBe(2);expect(result.kept).toBe(0);
  expect(result.card).toEqual({...card,dueDate:earlier,learningPath:card.learningPath!.map(s=>s.id==='answers'?{...s,targetDate:'2026-12-24'}:s.id==='print'?{...s,targetDate:'2026-12-25'}:s)});
  const mixed=reviewRoadmapDeadline(card,value,{answers:{kind:'move',day:'2026-12-24'},print:{kind:'keep'}},today);
  expect(mixed).toMatchObject({moved:1,kept:1});
 });
 it('rejects missing/extra/invalid/elapsed/after-deadline moves and moved prerequisite contradictions',()=>{
  for(const bad of [
   {},{answers:{kind:'keep'}},{...keep,done:{kind:'keep'}},
   {answers:{kind:'move',day:''},print:{kind:'keep'}},
   {answers:{kind:'move',day:'2026-12-22'},print:{kind:'keep'}},
   {answers:{kind:'move',day:'2026-12-26'},print:{kind:'keep'}},
   {answers:{kind:'move',day:'2026-02-30'},print:{kind:'keep'}},
   {answers:{kind:'move',day:today},print:{kind:'keep'}},
   {answers:{kind:'keep'},print:{kind:'move',day:earlier}},
   {answers:{kind:'move',day:earlier},print:{kind:'move',day:'2026-12-24'}},
  ])expect(reviewRoadmapDeadline(card,value,bad as Record<string,RoadmapDeadlineChoice>,today)).toHaveProperty('error');
  expect(reviewRoadmapDeadline(card,{...value,dueDate:'2026-12-22'},keep,today)).toHaveProperty('error'); // safe target now also affected, needs explicit choice
  expect(reviewRoadmapDeadline(card,{...value,dueDate:original},keep,today)).toHaveProperty('error');
  expect(roadmapDeadlineRows({...card,learningPath:[step('missing','Missing',original,['unknown'])]},earlier,today)).toBeNull();
  expect(reviewRoadmapDeadline({...card,completed:true},value,keep,today)).toHaveProperty('error');
 });
});
