import { describe, expect, it } from 'vitest';
import { checkAgendaSuggestion, chooseFreeTimeTask, previewAgendaDay, previewAgendaWindow, interpretPlannerMessage, reviewAgendaSlot, type HomeTaskItem } from '../src';

const start = new Date('2026-12-09T16:00:00+05:00');
const at = (localTime: string) => new Date('2026-12-09T' + localTime + ':00+05:00').toISOString();
const task = (id: string, duration: number | null, when?: string, patch: Partial<HomeTaskItem> = {}): HomeTaskItem => ({
  id, title: id, task_id: id, duration_min: duration, scheduled_at: when ? at(when) : null,
  status: 'pending', important: false, effort: 1, occurrence_date: '2026-12-09',
  xp_awarded: 0, coins_awarded: 0, ...patch,
});
const pk = 'Asia/Karachi';
describe('read-only Agenda day preview', () => {
  it('honors the first rest break, a timed study session and the task duration', () => {
    const tasks = [task('Grade 10 exam', 45, undefined, { important: true }), task('Notes', 25)];
    const plan = previewAgendaDay(tasks, start, pk, 30, [
      { id: 'study:ncst', title: 'NCST', starts_at: at('16:45'), ends_at: at('17:30') },
    ]);
    expect(plan.restMinutes).toBe(30);
    expect(plan.slots.map(slot => [slot.title, slot.startAt, slot.fixed])).toEqual([
      ['NCST', at('16:45'), true],
      ['Grade 10 exam', at('17:40'), false],
      ['Notes', at('18:35'), false],
    ]);
    expect(tasks.every(t => !t.scheduled_at)).toBe(true);
  });
  it('shows user-facing titles for conflicts and does not move overlapping timed items', () => {
    const plan = previewAgendaDay([task('Tuition', 180, '15:30'), task('Call', 10, '17:00'), task('Pickup', 10, '17:30')], start, pk);
    expect(plan.overlaps.map(item => item.titles)).toEqual([['Tuition','Call'],['Tuition','Pickup']]);
    expect(plan.slots[0].startAt).toBe(at('15:30'));
  });
  it('does not guess how long a timed commitment lasts or consume the rest after it', () => {
    const plan = previewAgendaDay([task('Class', null, '16:30'), task('Quiz', 20), task('Notes', 35), task('Draft', null)], start, pk);
    expect(plan.slots.map(x => x.title)).toEqual(['Quiz']);
    expect(plan.unscheduled.map(x => x.title)).toEqual(['Notes']);
    expect(plan.needsDetails).toEqual([{id:'Class', title:'Class', scheduled:true,missingDuration:true,missingClock:false},{id:'Draft', title:'Draft', scheduled:false,missingDuration:true,missingClock:false}]);
  });
  it('distinguishes a missing estimate, unresolved clock, and both, without guessing work',()=>{
    const time=task('Clock only',25,undefined,{schedule_time:'17:00'});
    const both=task('Both',null,undefined,{schedule_time:'18:00'});
    const plan=previewAgendaDay([time,both,task('No estimate',null),task('Valid',10)],start,pk);
    expect(plan.slots).toEqual([]);
    expect(plan.needsDetails).toEqual([
      {id:'Clock only',title:'Clock only',scheduled:true,missingClock:true,missingDuration:false},
      {id:'Both',title:'Both',scheduled:true,missingClock:true,missingDuration:true},
      {id:'No estimate',title:'No estimate',scheduled:false,missingClock:false,missingDuration:true}
    ]);
  });
  it('keeps a repaired estimate unscheduled when the real day is almost over', () => {
    const now=new Date(at('23:54')),plan=previewAgendaDay([task('River private task',18)],now,pk,0,[],new Date(+now+5*60_000).toISOString());
    expect(plan.needsDetails).toEqual([]);expect(plan.slots).toEqual([]);
    expect(plan.unscheduled).toEqual([{id:'River private task',title:'River private task'}]);
  });
  it('knows when midnight is in the profile time zone, and ignores completed work', () => {
    const plan = previewAgendaDay([task('No room', 65), task('Done', 5, undefined, {status:'done'})], new Date(at('23:00')), pk);
    expect(plan.slots).toEqual([]);
    expect(plan.unscheduled.map(x => x.title)).toEqual(['No room']);
  });
  it('does not schedule work on an unknown past commitment or a pending time without a timestamp', () => {
    const commitment = task('Class', null, '15:00');
    for (const input of [commitment, {...commitment, scheduled_at:null, schedule_time:'17:00'}]) {
      const plan = previewAgendaDay([input, task('Exam prep', 25)], start, pk);
      expect(plan.slots).toEqual([]);
      expect(plan.unscheduled.map(x => x.title)).toEqual(['Exam prep']);
    }
  });
  it('ignores stale and future occurrences even when they have no scheduled timestamp',()=>{
    const plan=previewAgendaDay([task('Yesterday',10,undefined,{occurrence_date:'2026-12-08'}),task('Tomorrow',10,undefined,{occurrence_date:'2026-12-10'}),task('Today',15)],start,pk);
    expect(plan.slots.map(slot=>slot.title)).toEqual(['Today']);
  });
  it('does not move overdue, skipped or finished tasks into later gaps', () => {
    const plan = previewAgendaDay([task('Old call', 15, '14:30'), task('Skipped', 25, undefined, {status:'skipped'})], start, pk);
    expect(plan.slots).toEqual([]);
    expect(plan.unscheduled).toEqual([]);
  });
});

it('does not suggest quick work during or across a timed study commitment', () => {
  const tasks = [task('Draft test', 20)];
  const commitments = [{starts_at:at('16:10'),ends_at:at('16:50')}];
  expect(chooseFreeTimeTask(tasks,start,new Date(at('17:00')),{commitments}).kind).toBe('next_commitment');
  expect(chooseFreeTimeTask(tasks,new Date(at('16:15')),new Date(at('16:45')),{commitments}).kind).toBe('next_commitment');
  expect(chooseFreeTimeTask(tasks,new Date(at('16:50')),new Date(at('17:20')),{commitments}).kind).toBe('task');
});


describe('confirm one suggested time without moving the rest of the day', () => {
  const draftTask=task('test',20,undefined,{kind:'one_off',important:true});
  const routine=task('routine',15,undefined,{kind:'routine'});
  const goingToClass=task('class',50,'16:45');
  const plan=previewAgendaDay([draftTask,routine,goingToClass],start,pk,25);
  const draftSlot=plan.slots.find(slot=>slot.id==='test')!;
  const suggestion=reviewAgendaSlot(draftSlot,[draftTask,routine,goingToClass],pk)!;
  it('rounds its lead time to a minute and shows the exact local day and clock time',()=>{
    const future=previewAgendaDay([draftTask],start,pk,0,[],at('16:05').replace(':00.000Z',':20.000Z'));
    expect(future.slots[0].startAt).toBe(at('16:06'));
    expect(suggestion).toMatchObject({startAt:at('16:25'),endAt:at('16:45'),day:'2026-12-09',time:'16:25'});
    expect(draftTask.scheduled_at).toBeNull();
  });
  it('never gives a save action to routines, fixed tasks or completed tasks',()=>{
    const routineSlot=previewAgendaDay([routine],start,pk).slots[0];
    expect(reviewAgendaSlot(routineSlot,[routine],pk)).toBeNull();
    expect(reviewAgendaSlot(plan.slots.find(slot=>slot.id==='class')!,[goingToClass],pk)).toBeNull();
    expect(reviewAgendaSlot(draftSlot,[{...draftTask,status:'done'}],pk)).toBeNull();
  });
  it('does not substitute a new slot when it expired or the task changed',()=>{
    expect(checkAgendaSuggestion(suggestion,[draftTask,goingToClass],start,pk)).toBeNull();
    expect(checkAgendaSuggestion(suggestion,[draftTask],new Date(at('16:25')),pk)).toMatch(/passed/);
    expect(checkAgendaSuggestion(suggestion,[{...draftTask,duration_min:25}],start,pk)).toMatch(/changed/);
    expect(checkAgendaSuggestion(suggestion,[{...draftTask,scheduled_at:at('16:10')}],start,pk)).toMatch(/changed/);
    expect(checkAgendaSuggestion(suggestion,[draftTask],start,'UTC')).toMatch(/time zone/);
  });
  it('rejects a newly booked class, study slot or commitment without an end',()=>{
    expect(checkAgendaSuggestion(suggestion,[draftTask,task('new',30,'16:30')],start,pk)).toMatch(/no longer fits/);
    expect(checkAgendaSuggestion(suggestion,[draftTask,task('new',null,'16:15')],start,pk)).toMatch(/no longer fits/);
    expect(checkAgendaSuggestion(suggestion,[draftTask],start,pk,[
      {id:'study:a',title:'Exam',starts_at:at('16:24'),ends_at:at('16:35')},
    ])).toMatch(/no longer fits/);
  });
  it('never converts a slot that ends at midnight or falls in a repeated clock hour into a save',()=>{
    const midnight=previewAgendaDay([draftTask],new Date(at('23:40')),pk).slots[0];
    expect(reviewAgendaSlot(midnight,[draftTask],pk)).toBeNull();
    const nyTask={...draftTask,occurrence_date:'2026-11-01'};
    const nyPlan=previewAgendaDay([nyTask],new Date('2026-11-01T01:10:00-04:00'),'America/New_York');
    expect(reviewAgendaSlot(nyPlan.slots[0],[nyTask],'America/New_York')).toBeNull();
  });
});

describe('explicit same-day available window',()=>{
  const window={day:'2026-12-09',zone:pk,start:'18:00',end:'19:15'};
  it('keeps the first rest inside the chosen window, preserves fixed commitments and leaves no-fit work unscheduled',()=>{
    const tasks=[task('Earlier',20,'16:30'),task('Late',20,'20:00'),task('Important',25,undefined,{important:true,kind:'one_off'}),task('Too long',70),task('Unknown',null)];
    const result=previewAgendaWindow(tasks,start,pk,window,15,[{id:'prayer',title:'Prayer break',domain:'prayer',starts_at:at('18:35'),ends_at:at('18:45')}]);
    expect('plan' in result).toBe(true);
    if(!('plan'in result))throw Error('unexpected window');
    expect(result.plan.slots.map(x=>[x.title,x.startAt,x.endAt])).toEqual([['Prayer break',at('18:35'),at('18:45')]]);
    expect(result.plan.unscheduled.map(x=>x.title)).toEqual(['Important','Too long']);
    expect(result.plan.needsDetails.map(x=>x.title)).toContain('Unknown');
    const smaller=[task('Fits',15,undefined,{kind:'one_off'})];
    const saved=previewAgendaWindow(smaller,start,pk,window,15);
    if(!('plan'in saved))throw Error('unexpected window');
    expect(saved.plan.slots[0]).toMatchObject({startAt:at('18:15'),endAt:at('18:30')});
    const review=reviewAgendaSlot(saved.plan.slots[0],smaller,pk)!;
    expect(checkAgendaSuggestion(review,smaller,start,pk)).toBeNull();
    expect(smaller[0].scheduled_at).toBeNull();
  });
  it('rejects invalid, elapsed, stale, wrong-zone, overnight and DST-changing windows',()=>{
    for(const w of [{...window,start:'16:00'},{...window,start:'25:00'},{...window,end:'17:00'},{...window,end:'00:10'},{...window,day:'2026-12-10'},{...window,zone:'UTC'}]){
      expect(previewAgendaWindow([],start,pk,w)).toHaveProperty('error');
    }
    expect(previewAgendaWindow([],new Date('2026-11-01T00:10:00-04:00'),'America/New_York',{day:'2026-11-01',zone:'America/New_York',start:'00:30',end:'03:30'})).toHaveProperty('error');
    expect(previewAgendaWindow([],new Date('2026-11-01T00:10:00-04:00'),'America/New_York',{day:'2026-11-01',zone:'America/New_York',start:'01:30',end:'02:30'})).toHaveProperty('error');
  });
  it('refuses new work after an unresolved or unestimated timed item and keeps a crossing commitment',()=>{
    const earlier=task('Earlier class',null,'16:30');
    const work=task('Work',20,undefined,{kind:'one_off'});
    const blocked=previewAgendaWindow([earlier,work],start,pk,window);
    if(!('plan'in blocked))throw Error('unexpected window');
    expect(blocked.plan.slots).toHaveLength(0);
    expect(blocked.plan.unscheduled).toEqual([{id:'Work',title:'Work'}]);
    const crossing=previewAgendaWindow([task('Class',95,'17:00'),work],start,pk,window,0);
    if(!('plan'in crossing))throw Error('unexpected window');
    expect(crossing.plan.slots.map(x=>x.title)).toEqual(['Class','Work']);
    expect(crossing.plan.slots[1].startAt).toBe(at('18:45'));
    const oldOverlap=previewAgendaWindow([task('Earlier A',40,'16:10'),task('Earlier B',40,'16:25'),work],start,pk,window);
    if(!('plan'in oldOverlap))throw Error('unexpected window');
    expect(oldOverlap.plan.overlaps).toEqual([]);
    const actualOverlap=previewAgendaWindow([task('Meeting A',60,'17:40'),task('Meeting B',30,'18:10')],start,pk,window);
    if(!('plan'in actualOverlap))throw Error('unexpected window');
    expect(actualOverlap.plan.overlaps[0].titles).toEqual(['Meeting A','Meeting B']);
  });
});

it('interprets only an explicit today window and never flattens vague or tomorrow requests',()=>{
  expect(interpretPlannerMessage('Plan my day from 18:00 to 19:30')).toEqual({kind:'day_window',start:'18:00',end:'19:30'});
  expect(interpretPlannerMessage('Please plan my tasks today from 09:00 to 10:45.')).toEqual({kind:'day_window',start:'09:00',end:'10:45'});
  expect(interpretPlannerMessage('Plan my day from 6pm to 7:30 pm')).toEqual({kind:'day_window',start:'18:00',end:'19:30'});
  expect(interpretPlannerMessage('Plan my day from 7pm to 6pm').kind).toBe('clarify');
  for(const text of ['Plan my day tomorrow from 18:00 to 19:30','Plan my day from 6 to 7','Plan my day from 25:00 to 26:30','Plan my day from 18:00 to 19:30 and 20:00 to 21:00']){
    expect(interpretPlannerMessage(text).kind).toBe('clarify');
  }
});
