import {describe,it,expect} from 'vitest';
import {chatStudyReminderEdit,applyStudyReminderEdit,studyReminderEditPatch,studyReminderChoices,computeStudyReminderPlan,type ProjectCard,type StudySession} from '../src';
const today='2026-12-23',zone='UTC',now=new Date(today+'T11:00:00Z'),request={topic:'Subnetting',exam:'Networks',day:'2026-12-24'};
const session:StudySession={id:'s1',day:request.day,topic:'Subnetting',minutes:30,complete:false,onAgenda:true,plannedTime:'10:00',reminderTime:'10:00',chapterId:'chapter1'};
const other:StudySession={...session,id:'s2',plannedTime:'18:00',reminderTime:'18:00',onAgenda:false};
const card:ProjectCard={id:'exam',title:'Networks',kind:'exam',dueDate:'2026-12-29',nextStep:'',progress:[],studyPlan:{targetMinutes:80,sessions:[session,other]}};
const cards=[card],choice=studyReminderChoices(cards,request,today)![0];
describe('explicit study reminder edit',()=>{
 it('parses only explicit named study reminder changes and delegates exact identity/date',()=>{
  expect(chatStudyReminderEdit('Change study reminder for Subnetting | Networks | tomorrow to 18:30',today)).toEqual({kind:'review',edit:{request,proposal:{action:'set',time:'18:30'}}});
  expect(chatStudyReminderEdit('Turn off study reminder for Subnetting tomorrow',today)).toEqual({kind:'review',edit:{request:{topic:'Subnetting',day:request.day},proposal:{action:'disable'}}});
  expect(chatStudyReminderEdit('Turn on reminder for my study session Subnetting tomorrow',today)).toEqual({kind:'review',edit:{request:{topic:'Subnetting',day:request.day},proposal:{action:'enable'}}});
  expect(chatStudyReminderEdit('Edit study reminder for Subnetting',today)).toEqual({kind:'review',edit:{request:{topic:'Subnetting'},proposal:{action:'review'}}});
  expect(chatStudyReminderEdit('Set study reminder for Subnetting at 9:30',today)).toEqual({kind:'review',edit:{request:{topic:'Subnetting'},proposal:{action:'set',time:'09:30'}}});
  for(const command of ['Change study reminder for Subnetting to 27:00','Change study reminder for Subnetting to 6 pm','Turn off study reminder for Subnetting to 12:00','Edit study reminder for Subnetting; delete other tasks','Edit study reminder for Subnetting and delete it'])expect(chatStudyReminderEdit(command,today)).toEqual({kind:'clarify'});
  for(const command of ['Remind me to study Subnetting','Check study reminder for Subnetting','Edit reminder for my medication','Change reminder for Read notes'])expect(chatStudyReminderEdit(command,today)).toBeNull();
 });
 it('updates only exact selected clock, preserves all other bytes and shared scheduler',()=>{
  const result=applyStudyReminderEdit(cards,request,choice,{enabled:true,time:'12:30'},today,zone,now);
  expect('cards'in result).toBe(true);if(!('cards'in result))return;
  expect(result.cards[0].studyPlan?.sessions).toEqual([{...session,plannedTime:'12:30',reminderTime:'12:30'},other]);
  expect(cards[0].studyPlan?.sessions).toEqual([session,other]);
  const alarms=computeStudyReminderPlan(result.cards,'owner',now,{enabled:true,timeZone:zone});expect(alarms.items.map(a=>a.at.toISOString())).toEqual(['2026-12-24T12:30:00.000Z','2026-12-24T18:00:00.000Z']);
 });
 it('disables the alert without clearing or moving the saved clock, including legacy and elapsed today',()=>{
  const result=applyStudyReminderEdit(cards,request,choice,{enabled:false,time:'23:00'},today,zone,now);
  expect('cards'in result&&result.cards[0].studyPlan?.sessions).toEqual([{...session,reminderTime:null},other]);
  if('cards'in result)expect(computeStudyReminderPlan(result.cards,'owner',now,{enabled:true,timeZone:zone}).items).toHaveLength(1);
  expect(studyReminderEditPatch({...session,plannedTime:undefined},false,'',today,zone,now)).toEqual({patch:{plannedTime:'10:00',reminderTime:null}});
  expect(studyReminderEditPatch({...session,day:today},false,'',today,zone,now)).toEqual({patch:{plannedTime:'10:00',reminderTime:null}});
  const unlinked=[{...card,studyPlan:{targetMinutes:80,sessions:[{...session,onAgenda:undefined}]}}];
  const target=studyReminderChoices(unlinked,request,today)![0],saved=applyStudyReminderEdit(unlinked,request,target,{enabled:true,time:'12:00'},today,zone,now);
  expect('cards'in saved&&saved.cards[0].studyPlan?.sessions[0].onAgenda).toBeUndefined();
 });
 it('refuses stale choice, completed, archived, elapsed enable, invalid/ambiguous clocks and no-op',()=>{
  const changed=[{...card,studyPlan:{targetMinutes:80,sessions:[{...session,minutes:31},other]}}];
  for(const c of [changed,[{...card,archived:{day:today,zone}}]])expect('error'in applyStudyReminderEdit(c,request,choice,{enabled:true,time:'12:00'},today,zone,now)).toBe(true);
  for(const [s,enabled,time] of [[{...session,complete:true},false,''],[{...session,day:today},true,'10:00'],[session,true,'25:00'],[session,true,'10:00'],[{...session,plannedTime:undefined},true,'10:00'],[{...session,reminderTime:null},false,'']] as const)expect('error'in studyReminderEditPatch(s,enabled,time,today,zone,now)).toBe(true);
  expect('error'in studyReminderEditPatch({...session,day:'2026-11-01',plannedTime:undefined,reminderTime:'01:30'},false,'','2026-11-01','America/New_York',new Date('2026-11-01T04:00Z'))).toBe(true);
  expect('error'in studyReminderEditPatch({...session,plannedTime:'10:00',reminderTime:'11:00'},false,'',today,zone,now)).toBe(true);
 });
});
