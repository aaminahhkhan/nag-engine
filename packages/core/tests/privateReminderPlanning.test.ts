import {describe,it,expect} from 'vitest';
import {privateReminderPlanning,laterPrivateReminderPlanning,laterPrivateReminderDay,upcomingPrivateReminderBlocks,overlapsPrivateReminder,createMedicationReminder,emptyMedicationStore,
  chooseFreeTimeTask,previewAgendaDay,agendaTimeline,weeklyOverview,proposeStudySlots,applyStudySlots,
  type MedicationReminder,type HomeTaskItem,type ProjectCard} from '../src';

const today='2026-12-23',zone='Asia/Karachi',now=new Date(today+'T11:00Z');
const make=(id:string,times:string[],more:Partial<MedicationReminder>={}):MedicationReminder=>({
 ...createMedicationReminder({name:'PRIVATE-NAME',dose:'PRIVATE-DOSE',unit:'PRIVATE-UNIT',instructions:'PRIVATE-INSTRUCTIONS',source:'PRIVATE-SOURCE',
 times,startDate:today,endDate:null},id,today+'T00:00Z',zone),...more});
const store=(reminders:MedicationReminder[])=>({...emptyMedicationStore(),reminders});
const task:HomeTaskItem={id:'task',task_id:'task',title:'Prepare lecture',duration_min:25,kind:'one_off',scheduled_at:null,status:'pending',important:false,effort:2,occurrence_date:today,xp_awarded:0,coins_awarded:0};
describe('private fixed reminder planning',()=>{
 it('uses pinned zones and profile day, joins simultaneous minutes, exposes no health content',()=>{
  const s=store([make('secret-id',['16:15']),make('other-id',['11:15'],{timeZone:'UTC'}),
    make('paused',['16:00'],{active:false}),make('ended',['16:01'],{startDate:'2026-12-21',endDate:'2026-12-22'}),
    make('future',['16:30'],{startDate:'2026-12-25'})]);
  const before=JSON.stringify(s);
  const result=privateReminderPlanning(s,today,zone);
  expect(result.needsReview).toBe(false);
  expect(result.points.filter(p=>p.starts_at.startsWith(today))).toEqual([{id:'private-reminder:2026-12-23T11:15:00.000Z',title:'Private reminder',domain:'medication',starts_at:'2026-12-23T11:15:00.000Z',ends_at:'2026-12-23T11:16:00.000Z'}]);
  expect(result.points.length).toBe(12);
  expect(JSON.stringify(result)).not.toMatch(/PRIVATE-|secret-id|other-id|paused|ended/);
  expect(JSON.stringify(s)).toBe(before);
 });
 it('does not use the capped alert queue or infer skipped/taken duration, and handles date line',()=>{
  const times=Array.from({length:10},(_,i)=>String(i+8).padStart(2,'0')+':00');
  const many=privateReminderPlanning(store([make('one',times)]),today,zone);
  expect(many.points).toHaveLength(70);
  const across=privateReminderPlanning(store([make('west',['23:45'],{startDate:'2026-12-21',timeZone:'Etc/GMT+12'})]),today,'Pacific/Kiritimati');
  // 23:45 on the 21st UTC-12 is 01:45 on the 23rd UTC+14.
  expect(across.points[0].starts_at).toBe('2026-12-22T11:45:00.000Z');
  const old=upcomingPrivateReminderBlocks(many.points,new Date(today+'T13:00Z'));
  expect(old.every(p=>Date.parse(p.ends_at)>Date.parse(today+'T13:00Z'))).toBe(true);
 });
 it('flags skipped/repeated wall clocks rather than guessing an instant',()=>{
  for(const [day,time] of [['2026-03-08','02:30'],['2026-11-01','01:30']]){
   const r=make('dst',[time],{timeZone:'America/Los_Angeles',startDate:day,endDate:day});
   const result=privateReminderPlanning(store([r]),day,'UTC');
   expect(result).toEqual({points:[],needsReview:true});
   expect(privateReminderPlanning(store([{...r,active:false}]),day,'UTC')).toEqual({points:[],needsReview:false});
  }
  expect(privateReminderPlanning(store([]),today,'invalid-zone').needsReview).toBe(true);
 });
 it('shows only distinct saved clock labels on an exact future profile date, without health content',()=>{
  const date='2027-01-01',s=store([make('redacted-id',['11:15'],{timeZone:'UTC',startDate:date,endDate:date}),
   make('same-instant',['16:15'],{startDate:date,endDate:date}),make('prior-zone',['23:30'],{timeZone:'UTC',startDate:'2026-12-31',endDate:'2026-12-31'}),
   make('future',['16:20'],{startDate:'2027-01-02'}),make('paused',['16:00'],{active:false})]);
  const before=JSON.stringify(s);
  expect(laterPrivateReminderDay(s,today,date,zone)).toEqual({clocks:['04:30','16:15'],needsReview:false});
  const redacted=laterPrivateReminderPlanning(s,today,date,zone)!;expect(redacted.needsReview).toBe(false);expect(redacted.points).toHaveLength(2);expect(redacted.points.every(p=>p.title==='Private reminder'&&Date.parse(p.ends_at)-Date.parse(p.starts_at)===60000)).toBe(true);expect(JSON.stringify(redacted)).not.toContain('redacted-id');
  expect(laterPrivateReminderDay(s,today,'2027-01-02',zone)).toEqual({clocks:['16:20'],needsReview:false});
  expect(laterPrivateReminderDay(s,today,today,zone)).toBeNull();
  expect(laterPrivateReminderDay(s,today,'2028-01-01',zone)).toBeNull();
  expect(laterPrivateReminderDay(s,today,date,'bad-zone')).toBeNull();
  expect(JSON.stringify(s)).toBe(before);
 });
 it('labels two exact instants with the same calendar clock and refuses ambiguous source times',()=>{
  const date='2027-11-07',base='2027-10-20';
  const s=store([make('first',['05:30'],{timeZone:'UTC',startDate:date,endDate:date}),make('second',['06:30'],{timeZone:'UTC',startDate:date,endDate:date}),
    make('ambiguous',['01:45'],{timeZone:'America/New_York',startDate:date,endDate:date})]);
  expect(laterPrivateReminderDay(s,base,date,'America/New_York')).toEqual({clocks:['01:30 UTC-04:00','01:30 UTC-05:00'],needsReview:true});
  const west=store([make('west',['23:45'],{timeZone:'Etc/GMT+12',startDate:'2026-12-30',endDate:'2026-12-30'})]);
  expect(laterPrivateReminderDay(west,today,'2027-01-01','Pacific/Kiritimati')).toEqual({clocks:['01:45'],needsReview:false});
 });
 it('prevents a free-time suggestion, plans around the minute and refuses overlapping reviewed moves',()=>{
  const {points}=privateReminderPlanning(store([make('med',['16:15'])]),today,zone);
  const blocks=upcomingPrivateReminderBlocks(points,now);
  expect(chooseFreeTimeTask([task],now,new Date(today+'T11:45Z'),{commitments:blocks,timeZone:zone})).toMatchObject({kind:'next_commitment'});
  const preview=previewAgendaDay([task],now,zone,0,blocks);
  const reminder=preview.slots.find(s=>s.domain==='medication')!;
  expect(reminder.fixed).toBe(true);expect(reminder.startAt).toBe(today+'T11:15:00.000Z');
  expect(preview.slots.find(s=>s.id==='task')!.startAt).toBe(today+'T11:26:00.000Z');
  expect(overlapsPrivateReminder(blocks,today,'16:00',zone,25)).toBe(true);
  expect(overlapsPrivateReminder(blocks,today,'16:16',zone,25)).toBe(false);
  expect(overlapsPrivateReminder(blocks,today,'15:50',zone,25)).toBe(false);
 });
 it('redacts weekly/timeline entries and requires re-review if a new reminder overlaps quiet study',()=>{
  const {points}=privateReminderPlanning(store([make('med',['16:15'])]),today,zone);
  const timeline=agendaTimeline([],[],[],today,zone,[],points);
  expect(timeline[0]).toMatchObject({source:'private-reminder',time:'16:15',title:'Private reminder',status:'pending'});
  expect(timeline[0].duration).toBeUndefined();expect(timeline[0].taskId).toBeUndefined();
  expect(weeklyOverview([],[],[],today,zone,points)[0]).toMatchObject({openTasks:0,protectedWindows:1});
  const card:ProjectCard={id:'exam',title:'Test exam',kind:'exam',dueDate:'2027-01-01',nextStep:'',progress:[],studyPlan:{targetMinutes:25,sessions:[
   {id:'study',day:today,topic:'Arrays',minutes:25,onAgenda:true,complete:false}]}};
  const snapshot={day:today,zone,at:now.toISOString(),tasks:[]};
  const window={start:'16:05',end:'17:30'};
  const original=proposeStudySlots([card],snapshot,window,[],now);
  if('error'in original)throw Error(original.error);
  expect(original.slots[0].time).toBe('16:05');
  expect(applyStudySlots([card],snapshot,window,points,now,original.slots)).toBeNull();
  expect(proposeStudySlots([card],snapshot,window,points,now)).toMatchObject({slots:[{time:'16:16'}]});
 });
});
