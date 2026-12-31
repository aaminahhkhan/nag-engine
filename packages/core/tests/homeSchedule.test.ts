import {describe,it,expect} from 'vitest';
import {homeSchedulePreview,type NamedStudyBlock} from '../src';
const now=new Date('2026-12-23T11:00:00Z'),zone='Asia/Karachi';
const block=(id:string,start:string,end:string,domain?:NamedStudyBlock['domain'],title='Private label'):NamedStudyBlock=>({id,title,domain,starts_at:'2026-12-23T'+start+'Z',ends_at:'2026-12-23T'+end+'Z'});
describe('Home saved non-task schedule',()=>{
 it('protects an active study, selects earliest upcoming today in profile zone and never claims free time',()=>{
  const study=block('study','10:50:00','11:20:00',undefined,'Networks exam');
  const rest=block('rest','11:30:00','12:00:00','rest');
  expect(homeSchedulePreview([study],[rest],now,zone,true)).toEqual({kind:'active',label:'Study',title:'Networks exam',clock:'15:50 – 16:20',overlaps:0});
  expect(homeSchedulePreview([study],[rest],new Date('2026-12-23T11:21:00Z'),zone,true)).toEqual({kind:'upcoming',label:'Rest',clock:'16:30 – 17:00',overlaps:0});
  expect(homeSchedulePreview([], [block('tomorrow','20:00:00','21:00:00','personal')],now,zone,true)).toEqual({kind:'empty'});
 });
 it('masks private/reminder titles, ignores private upcoming reminders, and identifies real overlapping public windows',()=>{
  const privatePoint=block('med','10:59:00','11:01:00','medication','Private medication name');
  const rest=block('rest','10:50:00','11:30:00','rest','Very private rest title');
  const study=block('study','10:55:00','11:20:00',undefined,'Networks');
  expect(homeSchedulePreview([], [privatePoint],now,zone,true)).toEqual({kind:'active',label:'Private time',overlaps:0});
  expect(homeSchedulePreview([], [block('med','11:01:00','11:02:00','medication')],now,zone,true)).toEqual({kind:'empty'});
  expect(homeSchedulePreview([study],[privatePoint,rest],now,zone,true)).toEqual({kind:'active',label:'Rest',clock:'15:50 – 16:30',overlaps:1});
 });
 it('preserves an overnight window and fails closed for unresolved sources, clocks or dates',()=>{
  const overnight={id:'rest',title:'Private sleep',domain:'rest' as const,starts_at:'2026-12-22T18:30:00Z',ends_at:'2026-12-22T21:00:00Z'};
  expect(homeSchedulePreview([], [overnight],new Date('2026-12-22T20:00:00Z'),zone,true)).toEqual({kind:'active',label:'Rest',clock:'From yesterday – 02:00',overlaps:0});
  expect(homeSchedulePreview([],[],now,zone,false)).toEqual({kind:'unverified'});
  expect(homeSchedulePreview([],[],now,'Not/AZone',true)).toEqual({kind:'unverified'});
  expect(homeSchedulePreview([], [{...overnight,ends_at:'bad'}],now,zone,true)).toEqual({kind:'unverified'});
 });
});

import {activeStudyBlocks,protectedTimeBlocks,homeScheduleSelection,homeWindowTimelineEntry,sameHomeWindowTarget,sameHomeWindowEntry,type HomePublicWindowTarget,type ProjectCard,type ProtectedTime} from '../src';
const day='2026-12-23';
describe('Home exact saved window entry',()=>{
 const sleep:ProtectedTime={id:'overnight',title:'Personal sleep name',kind:'rest',day:'2026-12-22',time:'23:30',minutes:180};
 const tuition:ProtectedTime={id:'class',title:'Private custom teaching name',kind:'work',day,time:'17:00',minutes:60};
 const other:ProtectedTime={...tuition,id:'other',title:'Another same-time commitment'};
 const at=new Date('2026-12-23T11:00:00Z');
 const choose=(rows:ProtectedTime[],clock=at)=>homeScheduleSelection([],protectedTimeBlocks(rows,clock,zone),clock,zone,true,rows);
 it('picks the exact protected source despite identical clock and keeps authored titles only in Agenda',()=>{
  const selected=choose([tuition,other]);
  expect(selected.preview).toEqual({kind:'upcoming',label:'Work / tuition',clock:'17:00 – 18:00',overlaps:0});
  const target=selected.target as HomePublicWindowTarget;
  expect(target.id).toBe('protected:class:'+day);
  const row=homeWindowTimelineEntry(target,[],[tuition,other],day,zone);
  expect(row).toMatchObject({source:'personal',protectedId:'class',title:tuition.title,day,time:'17:00'});
  expect(homeWindowTimelineEntry(target,[],[other],day,zone)).toBeNull();
  expect(homeWindowTimelineEntry(target,[],[{...tuition,time:'17:01'}],day,zone)).toBeNull();
  expect(homeWindowTimelineEntry(target,[],[tuition,tuition],day,zone)).toBeNull();
  expect(homeWindowTimelineEntry(target,[],[tuition],day,'UTC')).toBeNull();
  expect(sameHomeWindowTarget(choose([other]).target,target)).toBe(false);
 });
 it('opens the real continuation slice, not the original or following day and never a private reminder identity',()=>{
  const clock=new Date('2026-12-22T20:30:00Z'),selection=choose([sleep],clock);
  expect(selection.preview).toMatchObject({label:'Rest',clock:'From yesterday – 02:30'});
  const target=selection.target as HomePublicWindowTarget;
  expect(homeWindowTimelineEntry(target,[],[sleep],day,zone)).toMatchObject({key:'personal:overnight:2026-12-22:on:'+day,day,time:'00:00',endTime:'02:30'});
  expect(homeWindowTimelineEntry(target,[],[sleep],'2026-12-24',zone)).toBeNull();
  const privateBlock=block('private-identity','10:59:00','11:01:00','medication','Secret label');
  expect(homeScheduleSelection([],[privateBlock],at,zone,true)).toEqual({preview:{kind:'active',label:'Private time',overlaps:0},target:{source:'private'}});
 });
 it('distinguishes linked, card-only and previous-day study, accepts only ordinary completion status changes',()=>{
  const card:ProjectCard={id:'card',title:'Exam',kind:'exam',dueDate:'2026-12-28',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[{id:'s',day:'2026-12-22',minutes:90,topic:'Topic',complete:false,onAgenda:false,plannedTime:'23:30'}]}};
  const clock=new Date('2026-12-22T19:30:00Z');
  const selection=homeScheduleSelection(activeStudyBlocks([card],clock,zone),[],clock,zone,true);
  const target=selection.target as HomePublicWindowTarget;
  expect(selection.preview).toMatchObject({label:'Study',clock:'From yesterday – 01:00'});
  const row=homeWindowTimelineEntry(target,[card],[],day,zone)!;
  expect(row).toMatchObject({source:'study',cardOnlyStudy:true,day:'2026-12-22',studyRef:{cardId:'card',sessionId:'s'}});
  expect(homeWindowTimelineEntry(target,[card,card],[],day,zone)).toBeNull();
  const update=(change:Partial<NonNullable<ProjectCard['studyPlan']>['sessions'][number]>):ProjectCard=>({...card,studyPlan:{...card.studyPlan!,sessions:[{...card.studyPlan!.sessions[0],...change}]}});
  expect(homeWindowTimelineEntry(target,[update({minutes:85})],[],day,zone)).toBeNull();
  expect(homeWindowTimelineEntry(target,[card],[],day,'Not/AZone')).toBeNull();
  expect(sameHomeWindowEntry(row,homeWindowTimelineEntry(target,[update({topic:'Renamed'})],[],day,zone))).toBe(false);
  expect(sameHomeWindowEntry(row,homeWindowTimelineEntry(target,[update({complete:true})],[],day,zone))).toBe(true);
  expect(homeWindowTimelineEntry(target,[update({onAgenda:true})],[],day,zone)?.cardOnlyStudy).toBeUndefined();
 });
});
