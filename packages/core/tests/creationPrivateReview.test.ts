import {describe,it,expect,vi} from 'vitest';
import {creationPrivateReview,routineEditPrivateReview} from '../src/planner/creationPrivateReview';
import {emptyMedicationStore} from '../src/planner/medication';
import {scopedUniqueWallTimeResolver} from '../src/notifications/studyReminders';
import type {ProtectedTime} from '../src/planner/protectedTime';
import {validReviewedTaskCreation,parseReviewedTaskCreationReceipt,type ReviewedTaskCreation} from '../src/planner/reviewedTaskCreation';
const owner='00000000-0000-4000-8000-000000000071',id='00000000-0000-4000-8000-000000000072';
const request={owner,id,day:'2026-12-24',zone:'Asia/Karachi',task:{title:'Read notes',kind:'routine',effort:2,important:false,duration:30,clock:'14:00',days:[1,5],target_day:'2027-03-01',conflict_policy:'check'}} satisfies ReviewedTaskCreation;
describe('manual creation private review',()=>{
 it('checks the entire first active week even far in future and keeps override local',()=>{
  const windows=[{id:'class',title:'Private class',kind:'class' as const,day:'2027-03-05',time:'14:05',minutes:60}];
  expect(creationPrivateReview(request,[],windows,emptyMedicationStore())?.kind).toBe('conflict');
  expect(creationPrivateReview({...request,private_overlap_ack:true},[],windows,emptyMedicationStore())).toBeNull();
  expect(validReviewedTaskCreation({...request,private_overlap_ack:true},owner)).toBe(true);
  expect(validReviewedTaskCreation({...request,private_overlap_ack:false},owner)).toBe(false);
  expect(JSON.stringify(request.task)).not.toContain('private_overlap_ack');
 });
 it('checks later private one-offs, delayed repeat starts and pinned reminder dates within the first year',()=>{
  const late={id:'future-class',title:'Private later class',kind:'class' as const,day:'2027-04-02',time:'14:05',minutes:30};
  expect(creationPrivateReview(request,[],[late],emptyMedicationStore())?.kind).toBe('conflict');
  expect(creationPrivateReview(request,[],[{...late,day:'2027-04-01',days:[5]}],emptyMedicationStore())?.kind).toBe('conflict');
  expect(creationPrivateReview(request,[],[{...late,time:'18:00'}],emptyMedicationStore())).toBeNull();
  expect(creationPrivateReview(request,[],[{...late,day:'2028-03-03'}],emptyMedicationStore())).toBeNull();
  const medical={version:1 as const,reminders:[{id:'future-med',name:'Private',dose:'1',unit:'unit',instructions:'',times:['14:05'],startDate:'2027-04-02',endDate:'2027-04-02',source:'self',active:true,createdAt:'2026-12-24T00:00:00Z',timeZone:'Asia/Karachi'}],records:[]};
  expect(creationPrivateReview(request,[],[],medical)?.kind).toBe('conflict');
  expect(creationPrivateReview({...request,private_overlap_ack:true},[],[late],medical)).toBeNull();
 });
 it('bounded recurring private projection has no conflict for separate daily clocks',()=>{
  const many=Array.from({length:20},(_,i)=>({id:'separate-'+i,title:'Private separate '+i,kind:'rest' as const,day:'2027-03-01',time:'06:00',minutes:20,days:[1,2,3,4,5,6,7]}));
  const daily={...request,task:{...request.task,days:[1,2,3,4,5,6,7]}};
  const format=vi.spyOn(Intl.DateTimeFormat.prototype,'formatToParts');
  const start=performance.now();
  try{
   expect(creationPrivateReview(daily,[],many,emptyMedicationStore())).toBeNull();
   console.log('Private 365-day 20 repeated windows ms',Math.round(performance.now()-start),'Intl conversions',format.mock.calls.length);
   expect(format.mock.calls.length).toBeLessThan(6000);
  }finally{format.mockRestore();}
 });
 it('checks even a crossing-midnight start against a private next-day window',()=>{
  const overnight={...request,task:{...request.task,kind:'one_off' as const,days:null,clock:'23:45',duration:60}};
  expect(creationPrivateReview(overnight,[],[{id:'rest',title:'Private rest',kind:'rest',day:'2027-03-02',time:'00:10',minutes:30}],emptyMedicationStore())?.kind).toBe('conflict');
 });
 it('requires exact receipt review on new flagged requests',()=>{
  const review={zone:request.zone,today:request.day,task:request.task};
  const receipt={owner_id:owner,request_id:id,outcome:'conflict',review};
  expect(parseReviewedTaskCreationReceipt(receipt,request)).toBe('conflict');
  expect(parseReviewedTaskCreationReceipt({...receipt,review:{...review,task:{...request.task,title:'Other'}}},request)).toBeNull();
  expect(parseReviewedTaskCreationReceipt({owner_id:owner,request_id:id,outcome:'none'},request)).toBe('none');
 });
});

it('reviews only the actual changed series instants, including a retained individual clock when length changes',()=>{
 const rows=[{day:'2027-04-02',at:'2027-04-02T01:00:00Z'},{day:'2027-04-09',at:'2027-04-09T09:00:00Z'},{day:'2027-04-16',at:null}];
 const privateClass={id:'future',title:'Private',kind:'class' as const,day:'2027-04-02',time:'14:05',minutes:30};
 expect(routineEditPrivateReview(request,rows,[],[privateClass],emptyMedicationStore())).toBeNull();
 expect(routineEditPrivateReview(request,rows,[],[{...privateClass,time:'06:05'}],emptyMedicationStore())?.kind).toBe('conflict');
 expect(routineEditPrivateReview(request,rows,[],[{...privateClass,day:'2027-04-09'}],emptyMedicationStore())?.message).toContain('2027-04-09');
 expect(routineEditPrivateReview(request,[],[],[{...privateClass,time:'06:05'}],emptyMedicationStore())).toBeNull();
});


it('memoizes only exact date, clock and zone, including rejected clocks; Dates cannot mutate cached instants',()=>{
 const resolve=scopedUniqueWallTimeResolver();
 const format=vi.spyOn(Intl.DateTimeFormat.prototype,'formatToParts');
 try{
  const first=resolve('2027-04-02','14:00','Asia/Karachi')!;
  expect(first.toISOString()).toBe('2027-04-02T09:00:00.000Z');
  const calls=format.mock.calls.length;first.setTime(0);
  expect(resolve('2027-04-02','14:00','Asia/Karachi')?.toISOString()).toBe('2027-04-02T09:00:00.000Z');
  expect(format.mock.calls.length).toBe(calls);
  expect(resolve('2027-04-02','14:00','UTC')?.toISOString()).toBe('2027-04-02T14:00:00.000Z');
  expect(resolve('2027-04-03','14:00','Asia/Karachi')?.toISOString()).toBe('2027-04-03T09:00:00.000Z');
  expect(resolve('2027-04-02','14:01','Asia/Karachi')?.toISOString()).toBe('2027-04-02T09:01:00.000Z');
  for(const [day,clock] of [['2026-11-01','01:30'],['2026-03-08','02:30']]){
   expect(resolve(day,clock,'America/New_York')).toBeNull();const rejectedCalls=format.mock.calls.length;
   expect(resolve(day,clock,'America/New_York')).toBeNull();expect(format.mock.calls.length).toBe(rejectedCalls);
  }
  const beforeNew=format.mock.calls.length;
  expect(scopedUniqueWallTimeResolver()('2027-04-02','14:00','Asia/Karachi')?.toISOString()).toBe('2027-04-02T09:00:00.000Z');
  expect(format.mock.calls.length).toBeGreaterThan(beforeNew);
 }finally{format.mockRestore();}
});

it('shared wall instants retain each private entry’s duration, early departure and pinned prayer zone',()=>{
 const rows=[{day:'2027-04-02',at:'2027-04-02T09:00:00Z'}];
 const klass:ProtectedTime={id:'class',title:'Class',kind:'class',day:'2027-04-02',time:'13:00',minutes:90,
  earlyEnds:[{date:'2027-04-02',kind:'class',clock:'13:00',plannedMinutes:90,elapsedMs:45*60000,zone:'Asia/Karachi'}]};
 expect(routineEditPrivateReview(request,rows,[],[klass],emptyMedicationStore())).toBeNull();
 expect(routineEditPrivateReview(request,rows,[],[klass,{...klass,id:'longer',earlyEnds:[]}],emptyMedicationStore())?.kind).toBe('conflict');
 const pinned:ProtectedTime={id:'prayer',title:'Private prayer',kind:'prayer',day:'2027-04-02',time:'14:00',minutes:20,
  prayerWindow:{id:'pinned',prayer:'dhuhr',date:'2027-04-02',zone:'UTC',startsAt:'2027-04-02T13:55:00Z',endsAt:'2027-04-02T14:30:00Z'}};
 expect(routineEditPrivateReview(request,rows,[],[pinned],emptyMedicationStore())).toBeNull();
 expect(routineEditPrivateReview(request,rows,[],[pinned,{id:'local-rest',kind:'rest',title:'Rest',day:pinned.day,time:pinned.time,minutes:20}],emptyMedicationStore())?.kind).toBe('conflict');
});

it('never treats an ambiguous or skipped private wall clock as safe even when overlaps are acknowledged',()=>{
 const reviewed={...request,zone:'America/New_York',private_overlap_ack:true} as const;
 for(const [day,clock,at] of [['2027-03-14','02:30','2027-03-14T18:00:00Z'],['2027-11-07','01:30','2027-11-07T19:00:00Z']]){
  const conflicting:ProtectedTime={id:'rest',title:'Private rest',kind:'rest',day,time:clock,minutes:20};
  const rows=[{day,at}];
  expect(routineEditPrivateReview(reviewed,rows,[],[conflicting,{...conflicting,id:'second'}],emptyMedicationStore())).toMatchObject({kind:'unavailable',message:expect.stringContaining(day)});
 }
});
