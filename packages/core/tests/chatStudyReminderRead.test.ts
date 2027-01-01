import {describe,it,expect} from 'vitest';
import {chatStudyReminderRead,studyReminderChoices,diagnoseStudyReminder,studyReminderRangeCurrent,type StudyReminderReadSource,type StudyReminderPhoneStatus,type StudyReminderRequest} from '../src/notifications/chatStudyReminderRead';
import {computeStudyReminderPlan,type ProjectCard,type StudySession} from '../src';
const today='2026-12-23',zone='Asia/Karachi',owner='owner',now=new Date('2026-12-23T11:00:00Z');
const scope={owner,today,zone,now};
const source:StudyReminderReadSource={owner,day:today,zone,accountEnabled:true,deviceAlert:true,quietStart:null,quietEnd:null};
const request:StudyReminderRequest={topic:'Routing'};
const session:StudySession={id:'session',topic:'Routing',day:'2026-12-24',minutes:30,complete:false,onAgenda:true,reminderTime:'18:00'};
const card:ProjectCard={id:'exam',title:'Networks',kind:'exam',nextStep:'',dueDate:'2026-12-30',progress:[],studyPlan:{targetMinutes:90,sessions:[session]}};
const cards=[card],choice=studyReminderChoices(cards,request,today)![0];
const browser={kind:'browser'} as const;
function d(s:Partial<StudySession>={},settings:Partial<StudyReminderReadSource>={},phone:StudyReminderPhoneStatus=browser){
 const c=[{...card,studyPlan:{...card.studyPlan!,sessions:[{...session,...s}]}}];
 return diagnoseStudyReminder(c,request,studyReminderChoices(c,request,today)![0],{...source,...settings},phone,scope)!;
}
describe('saved study reminder diagnosis',()=>{
 it('recognizes explicit study questions and leaves general task/private creation unchanged',()=>{
  expect(chatStudyReminderRead("Why didn't you remind me about my study session Routing tomorrow?",today)).toEqual({kind:'review',request:{topic:'Routing',day:'2026-12-24'}});
  expect(chatStudyReminderRead('Will you remind me about study block Routing?',today)).toEqual({kind:'review',request});
  expect(chatStudyReminderRead('Check study reminder for Routing | Networks | tomorrow',today)).toEqual({kind:'review',request:{topic:'Routing',exam:'Networks',day:'2026-12-24'}});
  expect(chatStudyReminderRead('Check study reminder for Routing and delete it',today)).toEqual({kind:'clarify'});
  expect(chatStudyReminderRead('Check study reminder for Routing | Networks | 2026-02-30',today)).toEqual({kind:'clarify'});
  for(const input of ['Remind me to study Routing','Check reminder for Routing','Why didn’t you remind me about medication?'])expect(chatStudyReminderRead(input,today)).toBeNull();
  expect(studyReminderRangeCurrent({topic:'Routing',day:'2026-12-22'},today)).toBe(false);
  expect(studyReminderRangeCurrent({topic:'Routing',day:'2027-12-24'},today)).toBe(false);
 });
 it('separates exact duplicate rows, ignores archives and refuses corrupt identity',()=>{
  const second={...card,id:'other',title:'Other exam',studyPlan:{...card.studyPlan!,sessions:[{...session,id:'other',day:today}]}};
  expect(studyReminderChoices([card,second],request,today)?.map(c=>[c.cardId,c.ordinal])).toEqual([['other',1],['exam',2]]);
  expect(studyReminderChoices([card,second],{...request,exam:'Networks'},today)).toEqual([choice]);
  expect(studyReminderChoices([{...card,archived:{day:today,zone}}],request,today)).toEqual([]);
  expect(studyReminderChoices([card,card],request,today)).toBeNull();
  expect(diagnoseStudyReminder([second,card],request,choice,source,browser,scope)).toBeNull();
 });
 it('refuses stale owner, clock, preference and session snapshots',()=>{
  for(const invalid of [undefined,{...source,owner:'other'},{...source,day:'2026-12-24'},{...source,zone:'UTC'},{...source,quietStart:'18:00'}])expect(diagnoseStudyReminder(cards,request,choice,invalid,browser,scope)).toBeNull();
  expect(diagnoseStudyReminder(cards,request,{...choice,session:{...session,minutes:31}},source,browser,scope)).toBeNull();
  expect(diagnoseStudyReminder(cards,request,choice,{...source,zone:'not-a-zone'},browser,{...scope,zone:'not-a-zone'})).toBeNull();
 });
 it('uses scheduler and existing settings rather than implying delivery',()=>{
  expect(d().plan).toContain('Planned by the saved settings');
  expect(d().note).toContain('not proof of registration or delivery');
  expect(d().phone).toContain('browser cannot deliver');
  expect(computeStudyReminderPlan(cards,owner,now,{enabled:true,timeZone:zone}).items).toHaveLength(1);
  expect(d({}, {accountEnabled:false}).plan).toContain('saved X reminders are off');
  expect(d({}, {deviceAlert:false}).plan).toContain('paused on this device');
  expect(d({}, {deviceAlert:null}).plan).toContain('unverified');
  expect(d({}, {quietStart:'17:00',quietEnd:'07:00'}).plan).toContain('quiet hours');
  expect(d({onAgenda:false}).linked).toBe(false);
  expect(cards[0].studyPlan?.sessions[0]).toEqual(session);
 });
 it('describes completed, missing and elapsed reminders safely',()=>{
  expect(d({complete:true}).plan).toContain('marked studied');
  expect(d({reminderTime:null}).plan).toContain('untimed');
  expect(d({reminderTime:null,plannedTime:'18:00'}).plan).toContain('no study reminder was chosen');
  expect(d({day:today,reminderTime:'10:00'}).plan).toContain('has passed');
  expect(d({plannedTime:'17:00'}).plan).toContain('needs review');
 });
 it('keeps legacy repeated clocks and explicit invalid clocks separate',()=>{
  const scope2={owner,today:'2026-11-01',zone:'America/New_York',now:new Date('2026-11-01T04:00Z')},s2={...source,day:scope2.today,zone:scope2.zone};
  const c=[{...card,studyPlan:{...card.studyPlan!,sessions:[{...session,day:scope2.today,reminderTime:'01:30'}]}}];
  expect(diagnoseStudyReminder(c,request,studyReminderChoices(c,request,scope2.today)![0],s2,browser,scope2)?.plan).toContain('earlier instant');
  const p=[{...c[0],studyPlan:{...c[0].studyPlan,sessions:[{...c[0].studyPlan.sessions[0],plannedTime:'01:30'}]}}];
  expect(diagnoseStudyReminder(p,request,studyReminderChoices(p,request,scope2.today)![0],s2,browser,scope2)?.plan).toContain('needs review');
 });
 it('distinguishes actual permission, channel and timing from plan',()=>{
  expect(d({}, {},{kind:'permission-blocked'}).phone).toContain('blocked in system settings');
  expect(d({}, {},{kind:'allowed',channel:'blocked',timing:'exact'}).phone).toContain('channel is blocked');
  expect(d({}, {},{kind:'allowed',channel:'available',timing:'approximate'}).phone).toContain('may be delayed');
  expect(d({}, {},{kind:'unknown'}).phone).toContain('could not be verified');
  expect(d({}, {},{kind:'allowed',channel:'available',timing:'exact'}).attention).toBe(false);
 });
});
