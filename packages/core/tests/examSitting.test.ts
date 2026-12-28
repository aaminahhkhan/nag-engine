import {describe,it,expect} from 'vitest';
import {agendaTimeline,applyReviewedProtectedTime,decodeProtectedTimes,protectedOccurrence,protectedTimeBlocks,previewAgendaDay,chooseFreeTimeTask,computeProtectedReminderPlan,validProtectedTime,captureProtectedTime,reviewProtectedBatch,laterProtectedDay,privateTaskWindowCheck,emptyMedicationStore,type ProtectedTime} from '../src';
const today='2026-12-23',zone='UTC',now=new Date(today+'T11:00:00Z');
const exam:ProtectedTime={id:'exam-sitting',kind:'exam',title:'Networks exam',day:'2026-12-24',time:'13:00',minutes:120,examZone:zone};
describe('fixed exam sitting (not an exam card, task or reminder)',()=>{
 it('requires one exact authored date and preserves the existing exam-card grammar',()=>{
  expect(captureProtectedTime('I have an exam Networks tomorrow',today,zone)).toBeNull();
  expect(captureProtectedTime('Protect time for exam sitting tomorrow from 1 pm to 3 pm',today,zone)).toMatchObject({kind:'draft',draft:{kind:'exam',day:'2026-12-24',time:'13:00',minutes:'120',reminderEnabled:false}});
  for(const msg of ['Protect time for exam sitting every day from 1 pm to 3 pm','Protect time for exam sitting from 1 pm to 3 pm','Remind me about exam sitting tomorrow at 1 pm for 2 hours','I have an exam sitting tomorrow from 1 to 3']) expect(captureProtectedTime(msg,today,zone),msg).toEqual({kind:'clarify'});
 });
 it('can be edited only as its own one-time entity, refuses duplicate, recurrence and care metadata',()=>{
  expect(validProtectedTime(exam)).toBe(true);
  for(const change of [{days:[4]},{reminderEnabled:true},{reminderEnabled:false},{cancelledDates:[]},{rescheduledDates:[]},{earlyEnds:[]}])expect(validProtectedTime({...exam,...change})).toBe(false);
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:[exam]}))).toEqual([exam]);
  expect(applyReviewedProtectedTime([exam],null,{...exam,id:'duplicate'})).toBeNull();
  expect(applyReviewedProtectedTime([exam],null,{...exam,id:'same-absolute',time:'18:00',examZone:'Asia/Karachi'})).toBeNull();
  expect(applyReviewedProtectedTime([exam],null,{...exam,id:'different-absolute',time:'13:00',examZone:'Asia/Karachi'})).not.toBeNull();
  expect(applyReviewedProtectedTime([exam],exam,{...exam,kind:'appointment'})).toBeNull();
  expect(applyReviewedProtectedTime([exam],exam,{...exam,time:'14:00'})).toEqual([{...exam,time:'14:00'}]);
  expect(applyReviewedProtectedTime([exam],{...exam,minutes:90},null)).toBeNull();
  expect(applyReviewedProtectedTime([exam],exam,null)).toEqual([]);
 });
 it('enters the real protected calendar and planner instead of generating other records',()=>{
  const blocks=protectedTimeBlocks([exam],now,zone);
  expect(blocks).toEqual([{id:'protected:exam-sitting:2026-12-24',title:exam.title,starts_at:'2026-12-24T13:00:00.000Z',ends_at:'2026-12-24T15:00:00.000Z',domain:'personal'}]);
  const rows=agendaTimeline([],[],[],today,zone,[exam]);expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({source:'personal',title:exam.title,day:exam.day,time:'13:00',endTime:'15:00',protectedId:exam.id,detail:'Protected · Exam sitting'});
  const task={id:'t',task_id:'t',title:'Revise',kind:'one_off' as const,status:'pending' as const,important:true,effort:2,duration_min:30,scheduled_at:null,occurrence_date:exam.day,xp_awarded:0,coins_awarded:0};
  const at=new Date(exam.day+'T12:55Z');
  expect(chooseFreeTimeTask([task],at,new Date(exam.day+'T14:30Z'),{commitments:blocks,timeZone:zone}).kind).toBe('next_commitment');
  expect(previewAgendaDay([task],at,zone,0,blocks).slots.find(s=>s.id==='t')?.startAt).toBe(exam.day+'T15:10:00.000Z');
  expect(computeProtectedReminderPlan([exam],'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(protectedOccurrence({...exam,day:'2026-11-01',time:'01:30',examZone:'America/New_York'},'UTC')).toBeNull();
  const distant={...exam,day:'2026-12-25',time:'00:30',examZone:'Asia/Karachi'};
  expect(laterProtectedDay([distant],'2026-12-24','UTC')[0]).toMatchObject({startsAt:'2026-12-24T19:30:00.000Z',date:'2026-12-24',continues:false,originalZone:'Asia/Karachi'});
  expect(laterProtectedDay([distant],'2026-12-25','UTC')).toEqual([]);
  expect(laterProtectedDay([{...distant,minutes:300}],'2026-12-25','UTC')[0]).toMatchObject({date:'2026-12-24',continues:true,originalZone:'Asia/Karachi'});
  expect(privateTaskWindowCheck('2026-12-24','20:00',20,'UTC',[],[distant],emptyMedicationStore())).toMatch(/overlaps/);
  expect(privateTaskWindowCheck('2026-12-25','20:00',20,'UTC',[],[distant],emptyMedicationStore())).toBeNull();
  expect(agendaTimeline([],[],[],today,'UTC',[distant])[0]).toMatchObject({day:'2026-12-24',time:'19:30',detail:'Protected · Exam sitting · original Asia/Karachi'});
 });
 it('retains distinct batch windows and rejects repeated exam drafts',()=>{
  const parsed=captureProtectedTime('I have an exam sitting tomorrow from 1 pm to 3 pm; lunch tomorrow from noon to 12:30 pm',today,zone);
  if(parsed?.kind!=='batch')throw Error('batch required');
  const items=parsed.drafts.map((draft,i)=>({id:'e'+i,draft,selected:true}));
  const result=reviewProtectedBatch(items,[],today,zone);
  expect(result).toMatchObject({entries:[{kind:'exam',time:'13:00',minutes:120},{kind:'meal',time:'12:00',minutes:30}]});
  expect(reviewProtectedBatch([{...items[0],draft:{...items[0].draft,days:[4]}}],[],today,zone)).toHaveProperty('error');
 });
});
