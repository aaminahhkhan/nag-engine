import {describe,it,expect} from 'vitest';
import {namedRevisionIntent,resolveNamedRevision,makeNamedRevisionSeed,verifyNamedRevisionSeed,proposeNamedRevision,applyNamedRevision,type ProjectCard,type StudySlotSnapshot,type NamedRevisionRequest} from '../src';
const today='2026-12-23',target='2026-12-24',zone='UTC',owner='owner',now=new Date(today+'T11:00:00Z');
const exam:ProjectCard={id:'exam',kind:'exam',title:'Networks exam',dueDate:'2026-12-29',nextStep:'',progress:[],chapters:[
 {id:'sub',subject:'Networking',title:'Subnetting',estimatedMinutes:30,difficulty:'medium',status:'learning'},
 {id:'rates',subject:'Networking',title:'Data rates',estimatedMinutes:25,difficulty:'medium',status:'not-started'}],
 revisionQuestions:[{id:'q1',chapterId:'sub',prompt:'Addresses?',answer:'32'},{id:'q2',chapterId:'sub',prompt:'Future?',answer:'x',schedule:{stage:1,lastReviewedOn:today,dueOn:'2026-12-25'}},{id:'q3',chapterId:'rates',prompt:'Rate?',answer:'x'}],
 studyPlan:{targetMinutes:60,sessions:[{id:'existing',day:target,topic:'Networking: Data rates',chapterId:'rates',minutes:25,complete:false,onAgenda:true,plannedTime:'15:30',reminderTime:null}]}};
const request:NamedRevisionRequest={exam:'Networks exam',chapter:'Subnetting',targetDay:target,window:{start:'14:00',end:'16:00'},minutes:null};
const snap:StudySlotSnapshot={day:target,zone,today,at:now.toISOString(),tasks:[]};
const blocks=[{id:'class',title:'Class',starts_at:target+'T14:00:00Z',ends_at:target+'T14:30:00Z'},{id:'rest',title:'Rest',starts_at:target+'T14:30:00Z',ends_at:target+'T15:00:00Z'}];
describe('named revision booking',()=>{
 it('parses only explicit exam, chapter, date and real free hours',()=>{
  expect(namedRevisionIntent('Plan revision for "Networks exam" chapter "Subnetting" tomorrow from 14:00 to 16:00',today)).toEqual({kind:'review',request});
  expect(namedRevisionIntent('Schedule revision for Networks exam chapter Networking / Subnetting on 2026-12-24 from 2 pm to 4 pm for 20 minutes',today)).toEqual({kind:'review',request:{...request,chapter:'Networking / Subnetting',minutes:20}});
  for(const m of ['Plan revision','Plan revision for Networks exam chapter Subnetting next week from 14:00 to 16:00','Plan revision for Networks exam chapter Subnetting tomorrow from 2 to 4','Plan revision for Networks exam chapter Subnetting on 2027-01-20 from 14:00 to 16:00','Plan revision for Networks exam chapter Subnetting tomorrow from 14:00 to 16:00 for 241 minutes'])expect(namedRevisionIntent(m,today)).toEqual({kind:'clarify'});
  expect(namedRevisionIntent('Show me my recall week',today)).toBeNull();
 });
 it('counts only saved chapter-specific due questions, checks identity and avoids duplicate or out-of-deadline plans',()=>{
  expect(resolveNamedRevision([exam],request,today)).toMatchObject({card:exam,chapter:exam.chapters![0],due:1,minutes:30});
  expect(resolveNamedRevision([exam,{...exam,id:'second'}],request,today)).toMatchObject({error:expect.stringContaining('More than one')});
  expect(resolveNamedRevision([{...exam,archived:{day:today,zone}}],request,today)).toMatchObject({error:expect.stringContaining('exact active exam')});
  expect(resolveNamedRevision([{...exam,dueDate:today}],request,today)).toMatchObject({error:expect.stringContaining('exam date')});
  expect(resolveNamedRevision([exam],{...request,chapter:'Data rates'},today)).toMatchObject({error:expect.stringContaining('already has')});
  expect(resolveNamedRevision([exam],{...request,targetDay:'2026-12-241'},today)).toMatchObject({error:expect.stringContaining('exact day')});
  expect(resolveNamedRevision([{...exam,chapters:[...exam.chapters!,{...exam.chapters![0],title:'Corrupt duplicate'}]}],request,today)).toMatchObject({error:expect.stringContaining('needs review')});
  expect(resolveNamedRevision([{...exam,revisionQuestions:[{...exam.revisionQuestions![0],schedule:{stage:1,lastReviewedOn:target,dueOn:'2026-12-25'}}]}],request,today)).toMatchObject({error:expect.stringContaining('need review')});
  const noDue={...exam,revisionQuestions:exam.revisionQuestions!.filter(q=>q.id!=='q1')};
  expect(resolveNamedRevision([noDue],request,today)).toMatchObject({error:expect.stringContaining('No saved recall questions')});
 });
 it('reuses the quiet planner and confirms exact one linked revision block, while never changing other records',()=>{
  const source=resolveNamedRevision([exam],request,today);if('error'in source)throw Error(source.error);
  const seed=makeNamedRevisionSeed(source,owner,today,zone,target,'new'),cards=[exam];
  expect(verifyNamedRevisionSeed(seed,owner,today,zone,cards)).toBe(true);
  expect(verifyNamedRevisionSeed(seed,'other',today,zone,cards)).toBe(false);
  const proposed=proposeNamedRevision(cards,snap,request.window,blocks,now,seed);if('error'in proposed)throw Error(proposed.error);
  expect(proposed.slots).toHaveLength(1);expect(proposed.slots[0]).toMatchObject({cardId:'exam',sessionId:'new',title:'Networking: Subnetting',time:'15:00',minutes:30,day:target});
  expect(exam.studyPlan!.sessions).toHaveLength(1);
  const saved=applyNamedRevision(cards,snap,request.window,blocks,now,seed,proposed.slots)!;
  expect(saved[0].studyPlan!.sessions).toEqual([...exam.studyPlan!.sessions,{id:'new',day:target,minutes:30,topic:'Networking: Subnetting',chapterId:'sub',complete:false,onAgenda:true,reminderTime:null,plannedTime:'15:00',studyMethod:'recall'}]);
  expect(saved[0].revisionQuestions).toEqual(exam.revisionQuestions);expect(saved[0].progress).toEqual(exam.progress);expect(saved[0].chapters).toEqual(exam.chapters);
  expect(applyNamedRevision(saved,snap,request.window,blocks,now,seed,proposed.slots)).toBeNull();
  const changed=[{...exam,revisionQuestions:exam.revisionQuestions!.map(q=>q.id==='q1'?{...q,answer:'changed'}:q)}];
  expect(applyNamedRevision(changed,snap,request.window,blocks,now,seed,proposed.slots)).toBeNull();
  const conflicts=[...blocks,{id:'another',title:'Another break',starts_at:target+'T15:00:00Z',ends_at:target+'T15:30:00Z'}];
  expect(applyNamedRevision(cards,snap,request.window,conflicts,now,seed,proposed.slots)).toBeNull();
  expect(proposeNamedRevision(cards,snap,request.window,conflicts,now,seed)).toMatchObject({slots:[],left:1});
  expect(applyNamedRevision(cards,snap,request.window,blocks,now,seed,[{...proposed.slots[0],time:'14:00'}])).toBeNull();
 });
});
