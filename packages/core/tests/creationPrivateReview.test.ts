import {describe,it,expect} from 'vitest';
import {creationPrivateReview,routineEditPrivateReview} from '../src/planner/creationPrivateReview';
import {emptyMedicationStore} from '../src/planner/medication';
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
  const start=performance.now();
  expect(creationPrivateReview(daily,[],many,emptyMedicationStore())).toBeNull();
  console.log('Private 365-day 20 repeated windows ms',Math.round(performance.now()-start));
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
