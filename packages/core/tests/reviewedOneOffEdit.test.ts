import {describe,it,expect} from 'vitest';
import {validReviewedOneOffEdit,decodeReviewedOneOffEdit,parseOneOffEditReview,parseOneOffEditReceipt,oneOffEditPrivateCheck,oneOffEditScheduleChanged,type ReviewedOneOffEdit} from '../src/planner/reviewedOneOffEdit';
import {emptyMedicationStore} from '../src/planner/medication';
import {accountKeysForDeletion} from '../src/planner/accountLocalStorage';
import {archiveDeviceKeys} from '../src/planner/accountArchive';
const owner='00000000-0000-4000-8000-000000000201',id='00000000-0000-4000-8000-000000000202';
const r={owner,id,day:'2026-12-24',zone:'Asia/Karachi',source:{id,task_id:owner,title:'Later',day:'2027-01-16',effort:2,important:false,minutes:25,status:'pending',clock:'09:30:00',task_clock:'09:30:00',at:'2027-01-16T04:30:00Z',override:false},change:{action:'edit',title:'New task',day:'2027-03-10',clock:'14:00',minutes:30,effort:3,important:true}} satisfies ReviewedOneOffEdit;
describe('reviewed one-off edit',()=>{
 it('binds the exact saved source and request to owner/calendar',()=>{
  expect(decodeReviewedOneOffEdit(JSON.stringify(r),owner)).toEqual(r);
  expect(decodeReviewedOneOffEdit(JSON.stringify(r),id)).toBeNull();
  expect(validReviewedOneOffEdit({...r,change:{...r.change,day:'2028-01-01'}},owner)).toBe(false);
  expect(validReviewedOneOffEdit({...r,source:{...r.source,status:'done'}},owner)).toBe(false);
  expect(parseOneOffEditReview({owner_id:owner,today:r.day,zone:r.zone,occurrence_id:id,outcome:'review',source:r.source},owner,r.day,r.zone,id)).toEqual(r.source);
  expect(parseOneOffEditReceipt({owner_id:owner,request_id:id,outcome:'saved',task_id:owner,occurrence_id:id,day:'2027-03-10',clock:'14:00:00',at:'2027-03-10T09:00:00Z',review:{zone:r.zone,today:r.day,source:r.source,change:r.change}},r)).toBe('saved');
  expect(parseOneOffEditReceipt({owner_id:owner,request_id:id,outcome:'saved',task_id:owner,occurrence_id:id,day:'2027-03-10',clock:'14:00:00',at:'2027-03-10T10:00:00Z',review:{zone:r.zone,today:r.day,source:r.source,change:r.change}},r)).toBeNull();
  expect(parseOneOffEditReceipt({owner_id:owner,request_id:id,outcome:'cancelled',review:{zone:r.zone,today:r.day,source:r.source,change:{...r.change,title:'Different'}}},r)).toBeNull();
  expect(parseOneOffEditReceipt({owner_id:id,request_id:id,outcome:'cancelled'},r)).toBeNull();
 });
 it('projects a recurring private commitment on a far-away date and preceding midnight locally',()=>{
  const medical=emptyMedicationStore();
  expect(oneOffEditScheduleChanged(r)).toBe(true);
  expect(oneOffEditPrivateCheck(r,[],[],medical)).toBeNull();
  const movedRaw:ReviewedOneOffEdit={...r,change:{...r.change,clock:r.source.clock}};
  expect(oneOffEditPrivateCheck(movedRaw,[],[],medical)).toBeNull();
  expect(parseOneOffEditReceipt({owner_id:owner,request_id:id,outcome:'saved',task_id:owner,occurrence_id:id,day:'2027-03-10',clock:'09:30:00',at:'2027-03-10T04:30:00Z',review:{zone:r.zone,today:r.day,source:r.source,change:movedRaw.change}},movedRaw)).toBe('saved');

  expect(oneOffEditPrivateCheck(r,[],[{id:'study',kind:'class',title:'Private class',day:'2026-12-25',time:'14:10',minutes:60,days:[1,2,3,4,5,6,7]}],medical)).toMatch(/overlaps/);
  const morning:ReviewedOneOffEdit={...r,change:{...r.change,clock:'00:15'}};
  expect(oneOffEditPrivateCheck(morning,[],[{id:'overnight',kind:'sleep',title:'Rest',day:'2027-03-09',time:'23:30',minutes:120}],medical)).toMatch(/overlaps/);
  expect(oneOffEditPrivateCheck({...r,change:{action:'archive'}},[],[],medical)).toBeNull();
 });
 it('includes the recovery copy in owner-only deletion and explicit export',()=>{
  const key='@lifequest/one-off-edit-review/v1/'+owner,other='@lifequest/one-off-edit-review/v1/'+id;
  expect(accountKeysForDeletion(owner,[key,other])).toEqual([key]);
  expect(archiveDeviceKeys(owner,'device-plans',[key,other])).toEqual([key]);
 });
});
