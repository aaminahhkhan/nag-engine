import {describe,it,expect} from 'vitest';
import {parseNamedFocus,isPrivateNamedFocusText,namedFocusMatches,verifyNamedFocusSeed,namedFocusWindowBlocker,namedFocusAgendaBlocker,namedFocusStartMatches,updateCardFocus,type NamedFocusSeed,type ProjectCard,type HomeTaskItem} from '../src';
const owner='fictional',day='2026-12-23',zone='UTC',now=new Date(day+'T11:00:00Z');
const exam:ProjectCard={id:'e',kind:'exam',title:'Networks',dueDate:'2027-01-30',nextStep:'Read',progress:[]};
const project:ProjectCard={...exam,id:'p',kind:'project'};
const seed:NamedFocusSeed={owner,day,zone,original:exam,focusMinutes:25};
const start={kind:'start' as const,minutes:25 as const,id:'f',zone};
const block={id:'rest',title:'Rest',starts_at:day+'T11:25:00Z',ends_at:day+'T11:45:00Z',domain:'rest' as const};
const task:HomeTaskItem={id:'t',task_id:'t',title:'Task',effort:2,important:false,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,schedule_time:'11:15',scheduled_at:day+'T11:15:00Z',duration_min:10};
describe('Named card focus review',()=>{
 it('requires a specific supported duration and literal exact card name',()=>{
  expect(parseNamedFocus('Focus for 25 minutes on exam: Networks')).toEqual({kind:'review',request:{title:'Networks',cardKind:'exam',minutes:25}});
  expect(parseNamedFocus('Please start a focus timer for 15 min on my Networks project.')).toMatchObject({request:{title:'Networks',cardKind:'project',minutes:15}});
  expect(parseNamedFocus('Focus for 45 min for card "Logic or Math"')).toMatchObject({request:{title:'Logic or Math',cardKind:'all',minutes:45}});
  for(const msg of ['Focus for 20 min on exam Networks','Focus on exam Networks','Focus for 15 min on exam Networks tomorrow','Focus for 25 min on project A; exam B','Focus for 45 min on card all','Focus for 15 min on exam:']){expect(isPrivateNamedFocusText(msg)).toBe(true);expect(parseNamedFocus(msg),msg).toEqual({kind:'clarify'});}
  for(const msg of ['Open focus & earn','I focused on my exam yesterday','Focus for 15 min','Plan my next step for exam Networks','yes'])expect(parseNamedFocus(msg)).toBeNull();
 });
 it('does not guess across shared names or silently start a different duration/card',()=>{
  expect(namedFocusMatches([exam,project],{title:' networks ',cardKind:'all',minutes:25})).toEqual([exam,project]);
  expect(namedFocusMatches([exam,project],{title:'Networks',cardKind:'exam',minutes:25})).toEqual([exam]);
  expect(namedFocusMatches([exam,project],{title:'Network',cardKind:'all',minutes:25})).toEqual([]);
  expect(namedFocusMatches([exam,exam],{title:'Networks',cardKind:'all',minutes:25})).toBeNull();
  expect(namedFocusMatches([{...exam,archived:{day,zone}}],{title:'Networks',cardKind:'all',minutes:25})).toEqual([]);
  expect(verifyNamedFocusSeed(seed,owner,day,zone,[exam,project])).toBe(exam);
  for(const [o,d,z,cards] of [['foreign',day,zone,[exam]],[owner,'2026-12-24',zone,[exam]],[owner,day,'Asia/Karachi',[exam]],[owner,day,zone,[{...exam,nextStep:'new'}]],[owner,day,zone,[exam,exam]]] as const)expect(verifyNamedFocusSeed(seed,o,d,z,cards)).toBeNull();
  expect(namedFocusStartMatches(seed,start)).toBe(true);
  expect(namedFocusStartMatches(seed,{...start,minutes:15})).toBe(false);
  expect(namedFocusStartMatches(seed,{...start,zone:'Asia/Karachi'})).toBe(false);
 });
 it('keeps overlap boundaries exact, protects saved time, and refuses midnight or ambiguous clocks',()=>{
  expect(namedFocusWindowBlocker(25,now,day,zone,[exam],[block],[])).toBeNull();
  expect(namedFocusWindowBlocker(45,now,day,zone,[exam],[block],[])).toMatch(/protected/);
  expect(namedFocusWindowBlocker(25,now,day,zone,[exam],[],[task])).toMatch(/Agenda task/);
  expect(namedFocusWindowBlocker(25,now,day,zone,[exam],[],[{...task,scheduled_at:null}])).toMatch(/needs review/);
  expect(namedFocusWindowBlocker(25,now,day,zone,[exam],[],[{...task,status:'done'}])).toBeNull();
  expect(namedFocusWindowBlocker(25,now,day,zone,[exam],[],[{...task,duration_min:null}])).toMatch(/estimated end/);
  expect(namedFocusAgendaBlocker(25,now,day,zone,[{day,clock:'11:15',at:null,minutes:10,virtual:true}])).toMatch(/overlaps/);
  expect(namedFocusAgendaBlocker(25,now,day,zone,[{day:'2026-12-22',clock:'23:45',at:'2026-12-22T23:45:00Z',minutes:720}])).toMatch(/overlaps/);
  expect(namedFocusAgendaBlocker(25,now,day,zone,[{day,clock:'10:15',at:day+'T10:15:00Z',minutes:null}])).toMatch(/estimated end/);
  expect(namedFocusWindowBlocker(25,new Date(day+'T23:55:00Z'),day,zone,[exam],[],[])).toMatch(/cross the profile day/);
  expect(namedFocusWindowBlocker(25,new Date('2026-12-24T00:05:00Z'),day,zone,[exam],[],[])).toMatch(/calendar changed/);
  expect(namedFocusWindowBlocker(25,now,day,zone,[{...exam,studyPlan:{targetMinutes:30,sessions:[{id:'s',day,topic:'Read',minutes:25,complete:false,onAgenda:true,plannedTime:'11:10'}]}}],[],[])).toMatch(/study window/);
 });
 it('reuses canonical exclusive local timer and creates no progress before reviewed log',()=>{
  const before=[exam,project],after=updateCardFocus(before,exam.id,start,day,+now);
  expect(after[0].focusSession).toMatchObject({id:'f',minutes:25,zone});
  expect(after[0].progress).toEqual([]);expect(after[1]).toBe(project);
  expect(updateCardFocus(after,project.id,{...start,id:'g'},day,+now)).toBe(after);
  expect(updateCardFocus([{...exam,completed:true}],exam.id,start,day,+now)[0].focusSession).toBeUndefined();
 });
});
