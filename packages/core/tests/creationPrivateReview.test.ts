import {describe,it,expect} from 'vitest';
import {creationPrivateReview} from '../src/planner/creationPrivateReview';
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
