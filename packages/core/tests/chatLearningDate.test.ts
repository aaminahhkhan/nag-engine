import {describe,expect,it} from 'vitest';
import {applyLearningDateReview,learningDateBlocker,makeLearningDateReview,parseChatLearningDate,verifyLearningDateReview,type LearningDateRequest,type LearningStep,type ProjectCard} from '../src';
const day='2026-12-23',zone='Asia/Karachi',owner='owner-a';
const path:LearningStep[]=[
 {id:'done',kind:'lesson',title:'Outline',minutes:10,prerequisites:[],targetDate:day,completedOn:day},
 {id:'a',kind:'practice',title:'Draft examples',minutes:20,prerequisites:['done'],targetDate:'2026-12-24'},
 {id:'b',kind:'review',title:'Check the answers',minutes:30,prerequisites:['a'],targetDate:'2026-12-27'},
 {id:'c',kind:'milestone',title:'Print handbook',minutes:15,prerequisites:['b'],targetDate:'2027-01-02'},
 {id:'d',kind:'practice',title:'References',minutes:null,prerequisites:[]},
];
const p:ProjectCard={id:'p',kind:'project',title:'Cedar teaching handbook',dueDate:'2027-01-10',nextStep:'Prepare notes',progress:[{id:'note',date:day,note:'Saved'}],learningPath:path,important:true};
const other={...p,id:'q',title:'Other project'};
const req:LearningDateRequest={step:'Check the answers',project:p.title,targetDate:'2026-12-28'};
const review=(r=req,cards=[p,other])=>makeLearningDateReview(cards,r,owner,day,zone)!;
describe('named personal roadmap target dates',()=>{
 it('parses narrow natural exact moves, optional project, explicit clear and profile-relative dates',()=>{
  expect(parseChatLearningDate('Move the roadmap target Check the answers in project Cedar teaching handbook to 2026-12-28',day)).toEqual(req);
  expect(parseChatLearningDate('Change the target date for Check the answers in project Cedar teaching handbook to 28 Dec 2026',day)).toEqual(req);
  expect(parseChatLearningDate('Set learning target date: References | Cedar teaching handbook to tomorrow',day)).toEqual({step:'References',project:p.title,targetDate:'2026-12-24'});
  expect(parseChatLearningDate('Clear target date for "Check the answers" in project "Cedar teaching handbook"',day)).toEqual({...req,targetDate:null});
  expect(parseChatLearningDate('Move roadmap target References to today',day)).toEqual({step:'References',targetDate:day});
  expect(parseChatLearningDate('Reschedule roadmap target References to Monday',day)).toEqual({step:'References',targetDate:'2026-12-28'});
  for(const m of ['Move the roadmap target','Move roadmap target References to yesterday','Move roadmap target References to 2026-02-30','Move roadmap target References to next week','Move roadmap target References to 2026-12-24; add task','Move roadmap target A in project B in project C to tomorrow','Move roadmap target References to 4pm'])expect(parseChatLearningDate(m,day)).toBe('clarify');
  for(const m of ['Move my task References to tomorrow','Move project Cedar teaching handbook to tomorrow','Show my roadmap targets','Mark learning step: References'])expect(parseChatLearningDate(m,day)).toBeNull();
 });
 it('updates only the exact reviewed open step via the existing writer and retains all other fields',()=>{
  const r=review(),before=[p,other],res=applyLearningDateReview(r,r.choices[0],before,owner,day,zone);
  expect(res).toEqual({cards:[{...p,learningPath:path.map(s=>s.id==='b'?{...s,targetDate:req.targetDate}:s)},other],targetDate:req.targetDate});
  expect(p.learningPath).toEqual(path);expect(before[1]).toBe(other);
  const clear=review({...req,targetDate:null});
  const c=applyLearningDateReview(clear,clear.choices[0],before,owner,day,zone);
  expect('cards'in c&&c.cards[0].learningPath?.[2]).toEqual({id:'b',kind:'review',title:'Check the answers',minutes:30,prerequisites:['a']});
  const undated=review({step:'References',project:p.title,targetDate:day});
  expect(applyLearningDateReview(undated,undated.choices[0],before,owner,day,zone)).toMatchObject({targetDate:day});
 });
 it('refuses checked/no-op/past/parent deadline, predecessor and dependent inversion',()=>{
  for(const [request,reason] of [
   [{...req,step:'Outline'},'already checked'],
   [{...req,targetDate:'2026-12-27'},'already the saved'],
   [{...req,step:'References',targetDate:null},'already has no'],
   [{...req,targetDate:'2027-01-11'},'after this project'],
   [{...req,targetDate:day},'dated prerequisite'],
   [{...req,targetDate:'2027-01-03'},'dependent step'],
  ] as [LearningDateRequest,string][]){const r=review(request);expect(learningDateBlocker(r.choices[0],r.request,day)).toContain(reason);expect(applyLearningDateReview(r,r.choices[0],[p,other],owner,day,zone)).toHaveProperty('error');}
  expect(makeLearningDateReview([p],{...req,targetDate:'2026-12-22'},owner,day,zone)).toBeNull();
  expect(makeLearningDateReview([{...p,archived:{day,zone}}],req,owner,day,zone)).toBeNull();
  expect(makeLearningDateReview([{...p,completed:true}],req,owner,day,zone)).toBeNull();
 });
 it('does not silently choose across multiple projects, excludes indistinguishable matches and validates exact snapshots',()=>{
  const r=review({step:req.step,targetDate:req.targetDate});
  expect(r.choices.map(c=>c.title)).toEqual([p.title,other.title]);
  const duplicate={...p,id:'p2'};
  const ambiguous=review(req,[p,duplicate]);expect(ambiguous.choices).toHaveLength(2);
  for(const c of ambiguous.choices)expect(learningDateBlocker(c,ambiguous.request,day)).toContain('identical');
  const distinct=review(req,[p,{...duplicate,dueDate:'2027-01-15'}]);expect(distinct.choices.every(c=>c.distinguishable)).toBe(true);
  expect(makeLearningDateReview([p,p],req,owner,day,zone)).toBeNull();
  expect(makeLearningDateReview([{...p,learningPath:[...path,{...path[0],id:'duplicate'}]}],req,owner,day,zone)).toBeNull();
  expect(makeLearningDateReview([p],{...req,step:'Check the answer'},owner,day,zone)).toBeNull();
  expect(verifyLearningDateReview(r,[p,other],owner,day,zone)).toBe(true);
  for(const [cards,o,d,z] of [[[p,other],'wrong',day,zone],[[p,other],owner,'2026-12-24',zone],[[p,other],owner,day,'UTC'],[[{...p,nextStep:'Peer edit'},other],owner,day,zone]] as [ProjectCard[],string,string,string][])expect(verifyLearningDateReview(r,cards,o,d,z)).toBe(false);
  expect(applyLearningDateReview(r,{...r.choices[0],step:{...r.choices[0].step,title:'Tampered'}},[p,other],owner,day,zone)).toHaveProperty('error');
 });
});
