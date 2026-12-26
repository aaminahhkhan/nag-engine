import {describe,expect,it} from 'vitest';
import {activeStudyBlocks,agendaTimeline,applyStudyCatchUp,computeStudyReminderPlan,proposeStudyCatchUp,studySessionClock,updateStudySession,type ProjectCard,type StudySession} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=new Date('2026-12-23T08:00Z');
const ref={cardId:'exam',sessionId:'quiet'};
const session:StudySession={id:'quiet',day,minutes:30,topic:'Proofs',complete:false,onAgenda:true,plannedTime:'15:00',reminderTime:null};
const card=(s:StudySession=session):ProjectCard=>({id:'exam',title:'Exam',kind:'exam',dueDate:'2026-12-31',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[s]}});
describe('independent study clock and optional alarm',()=>{
 it('shows the quiet clock in Agenda and protects its whole duration without scheduling an alert',()=>{
   const cards=[card()];
   expect(studySessionClock(session)).toBe('15:00');
   expect(agendaTimeline([],cards,[],day,zone).find(row=>row.source==='study')).toMatchObject({time:'15:00',duration:30});
   expect(activeStudyBlocks(cards,now,zone)).toMatchObject([{starts_at:'2026-12-23T10:00:00.000Z',ends_at:'2026-12-23T10:30:00.000Z'}]);
   expect(computeStudyReminderPlan(cards,'test',now,{enabled:true,timeZone:zone}).items).toEqual([]);
 });
 it('preserves legacy alarm-only sessions and turning the alarm off keeps the planned time',()=>{
   const legacy={...session,plannedTime:undefined,reminderTime:'15:00'};
   const before=[card(legacy)];
   expect(studySessionClock(legacy)).toBe('15:00');
   expect(computeStudyReminderPlan(before,'test',now,{enabled:true,timeZone:zone}).items).toHaveLength(1);
   const after=updateStudySession(before,ref,{kind:'edit',fields:{day,minutes:30,topic:'Proofs',onAgenda:true,plannedTime:'15:00',reminderTime:null}},day,zone);
   expect(activeStudyBlocks(after,now,zone)).toEqual(activeStudyBlocks(before,now,zone));
   expect(computeStudyReminderPlan(after,'test',now,{enabled:true,timeZone:zone}).items).toEqual([]);
 });
 it('rejects mismatch, skipped or repeated wall minute for a new explicit slot',()=>{
   const before=[card()];
   const fields={day,minutes:30,topic:'Proofs',onAgenda:true,plannedTime:'15:00',reminderTime:'15:01'};
   expect(updateStudySession(before,ref,{kind:'edit',fields},day,zone)).toBe(before);
   for(const [d,t] of [['2026-03-08','02:30'],['2026-11-01','01:30']]){
    expect(updateStudySession(before,ref,{kind:'edit',fields:{...fields,day:d,plannedTime:t,reminderTime:null}},'2026-01-01','America/Los_Angeles')).toBe(before);
   }
 });
 it('reviewed catch-up clears the old clock and rejects a stale clock review',()=>{
   const missed={...session,day:'2026-12-22'};
   const before=[card(missed)];const avail=[{day,minutes:40}];
   const plan=proposeStudyCatchUp(before,day,avail);
   expect(plan.moves[0].plannedTime).toBe('15:00');
   expect(applyStudyCatchUp([card({...missed,plannedTime:'16:00'})],day,avail,plan.moves)).toBeNull();
   const after=applyStudyCatchUp(before,day,avail,plan.moves)!;
   expect(after[0].studyPlan!.sessions[0]).toMatchObject({day,plannedTime:null,reminderTime:null});
 });
});

import {studyClockNeedsReview,unresolvedStudySessions} from '../src';
it('holds planning and alarms for newly saved ambiguous clocks instead of inventing an instant',()=>{
 const day='2026-11-01',zone='America/Los_Angeles',now=new Date('2026-11-01T07:00Z');
 const ambiguous={...session,day,plannedTime:'01:30',reminderTime:'01:30'};
 const cards=[card(ambiguous)];
 expect(studyClockNeedsReview(ambiguous,zone)).toBe(true);
 expect(unresolvedStudySessions(cards,day,zone)).toMatchObject([{sessionId:'quiet'}]);
 expect(agendaTimeline([],cards,[],day,zone).find(r=>r.source==='study')).toMatchObject({clockNeedsReview:true,time:null});
 expect(computeStudyReminderPlan(cards,'test',now,{enabled:true,timeZone:zone}).items).toEqual([]);
 // Legacy repeated alarms retain previous scheduling semantics.
 const legacy={...ambiguous,plannedTime:undefined};
 expect(studyClockNeedsReview(legacy,zone)).toBe(false);
 expect(computeStudyReminderPlan([card(legacy)],'test',now,{enabled:true,timeZone:zone}).items).toHaveLength(1);
});
