import {describe,expect,it} from 'vitest';
import {applyRevisionPause,applyRevisionRound,pausedRevisionProblem,validPausedRevision,type PausedRevisionRound,type ProjectCard,type RevisionQuestion,type RevisionRound} from '../src';
const owner='owner-a',day='2026-12-23',zone='Asia/Karachi';
const q1:RevisionQuestion={id:'q1',prompt:'Boundary?',answer:'One'};
const q2:RevisionQuestion={id:'q2',prompt:'Which?',answer:'Two',choices:['One','Two','Three'],correctChoice:1};
const card:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2027-01-29',nextStep:'Recall',revisionQuestions:[q1,q2],progress:[]};
const draft:PausedRevisionRound={version:1,ownerId:owner,cardId:card.id,id:'round',day,timeZone:zone,questions:[q1,q2],answers:[{question:q1,recalled:true}],revealed:true,selectedChoice:0,choiceOrders:{q2:[2,0,1]}};
function value(r:ReturnType<typeof applyRevisionPause>){if('error'in r)throw Error(r.error);return r.card;}
const paused=value(applyRevisionPause(card,undefined,draft,owner,day,zone));
describe('paused recall exact saved checkpoint',()=>{
 it('saves no grade, due date or reward; supports cold data and original MC identity',()=>{
   expect(paused).toEqual({...card,pausedRevision:draft});
   expect(validPausedRevision(JSON.parse(JSON.stringify(draft)))).toBe(true);
   expect(pausedRevisionProblem(draft,paused,owner,day,zone)).toBeNull();
   expect(applyRevisionPause(paused,draft,draft,owner,day,zone)).toEqual({card:paused});
 });
 it('rejects malformed order, prefix, duplicate, reveal and completed state',()=>{
   for(const invalid of [
     {...draft,choiceOrders:{q2:[0,0,2]}},{...draft,choiceOrders:{q2:[0,1,3]}},{...draft,choiceOrders:{q2:[0,1,2],extra:[0]}},
     {...draft,answers:[{question:q2,recalled:true,selectedChoice:1}]},{...draft,questions:[q1,q1]},
     {...draft,selectedChoice:null},{...draft,selectedChoice:9},{...draft,answers:[...draft.answers,{question:q2,recalled:true,selectedChoice:0}]},
     {...draft,answers:[...draft.answers,{question:q2,recalled:false,selectedChoice:0}],selectedChoice:0},
   ])expect(validPausedRevision(invalid)).toBe(false);
 });
 it('requires the exact owner, card, current date and question revision',()=>{
   expect(pausedRevisionProblem(draft,paused,'other',day,zone)).toMatch(/belong/);
   expect(pausedRevisionProblem(draft,{...paused,id:'other'},owner,day,zone)).toMatch(/belong/);
   expect(pausedRevisionProblem(draft,paused,owner,'2026-12-24',zone)).toMatch(/date/);
   expect(pausedRevisionProblem(draft,paused,owner,day,'UTC')).toMatch(/zone/);
   expect(pausedRevisionProblem(draft,{...paused,revisionQuestions:[q1,{...q2,answer:'One',correctChoice:0}]},owner,day,zone)).toMatch(/changed/);
   expect(pausedRevisionProblem(draft,{...paused,archived:{day,zone}},owner,day,zone)).toMatch(/belong/);
   expect(applyRevisionPause(paused,draft,undefined,'other',day,zone)).toHaveProperty('error');
   expect(applyRevisionPause(paused,undefined,draft,owner,day,zone)).toHaveProperty('error');
 });
 it('keeps the exact prior answers and choice order while re-pausing',()=>{
   const finished:PausedRevisionRound={...draft,answers:[...draft.answers,{question:q2,recalled:false,selectedChoice:0}],revealed:false,selectedChoice:null};
   const updated=value(applyRevisionPause(paused,draft,finished,owner,day,zone));
   expect(updated.progress).toEqual([]);expect(updated.pausedRevision).toEqual(finished);
   expect(applyRevisionPause(updated,finished,draft,owner,day,zone)).toHaveProperty('error');
   expect(applyRevisionPause(paused,draft,{...draft,choiceOrders:{q2:[0,1,2]}},owner,day,zone)).toHaveProperty('error');
   expect(applyRevisionPause(paused,draft,{...draft,answers:[{question:q1,recalled:false}]},owner,day,zone)).toHaveProperty('error');
   expect(applyRevisionPause(paused,draft,{...draft,selectedChoice:1},owner,day,zone)).toHaveProperty('error');
   expect(applyRevisionPause(paused,draft,{...finished,answers:[...draft.answers,{question:q2,recalled:true,selectedChoice:1}]},owner,day,zone)).toHaveProperty('error');
 });
 it('discards only a reviewed exact pause, including an expired one',()=>{
   expect(value(applyRevisionPause(paused,draft,undefined,owner,'2026-12-24',zone))).toEqual(card);
   expect(applyRevisionPause(paused,{...draft,id:'another'},undefined,owner,day,zone)).toHaveProperty('error');
 });
 it('logs the complete resumed round once, atomically clears its pause; partial or changed answers are refused',()=>{
   const result:RevisionRound={id:draft.id,day,timeZone:zone,answers:[...draft.answers,{question:q2,recalled:false,selectedChoice:0}]};
   expect(applyRevisionRound(paused,{...result,answers:[draft.answers[0]]},day,zone)).toHaveProperty('error');
   expect(applyRevisionRound(paused,{...result,answers:[{question:q1,recalled:false},result.answers[1]]},day,zone)).toHaveProperty('error');
   expect(applyRevisionRound(paused,{...result,answers:[draft.answers[0],{question:q2,recalled:true,selectedChoice:1}]},day,zone)).toHaveProperty('error');
   const saved=applyRevisionRound(paused,result,day,zone);if('error'in saved)throw Error(saved.error);
   expect(saved.card.pausedRevision).toBeUndefined();expect(saved.card.progress).toHaveLength(1);expect(saved.card.progress[0].revisionRound).toEqual(result);
   expect(saved.card.revisionQuestions?.map(q=>q.schedule?.dueOn)).toEqual(['2026-12-24','2026-12-24']);
   expect(applyRevisionRound(saved.card,result,day,zone)).toEqual(saved);
 });
 it('does not remove an unrelated pause when another review records a result',()=>{
   const result:RevisionRound={id:'other-round',day,timeZone:zone,answers:[{question:q1,recalled:true}]};
   const saved=applyRevisionRound(paused,result,day,zone);if('error'in saved)throw Error(saved.error);
   expect(saved.card.pausedRevision).toEqual(draft);expect(pausedRevisionProblem(draft,saved.card,owner,day,zone)).toMatch(/changed/);
 });
});
