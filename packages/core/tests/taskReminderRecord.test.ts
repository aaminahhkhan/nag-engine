import {describe,it,expect} from 'vitest';
import {selectTaskReminderRecord,taskReminderRecordStillMatches,type HomeTaskItem,type TaskContext,type ProjectTaskRecord} from '../src';
const owner='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',taskId='00000000-0000-4000-8000-000000000003';
const today='2026-12-23',day='2026-12-24',zone='UTC',now=new Date(today+'T11:00:00Z');
const task:HomeTaskItem={id,task_id:taskId,title:'Practice',kind:'one_off',effort:2,important:true,taskRevision:'a',occurrenceRevision:'b',schedule_time:'12:00:00',duration_min:30,scheduled_at:day+'T12:00:00+00:00',occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0};
const context:TaskContext={id:taskId,occurrence_id:id,title:task.title,scheduled_time:'12:00',scheduled_at:day+'T12:00:00Z',duration_min:30,occurrence_date:day,status:'pending',important:true,task_revision:'a',occurrence_revision:'b'};
const select=(t=task,c=context,rows=[t])=>selectTaskReminderRecord(c,rows,owner,today,zone,now);
describe('exact reminder record selection',()=>{
 it('uses exact occurrence, not same title, and normalizes only equivalent clocks',()=>{
  const sameName={...task,id:'00000000-0000-4000-8000-000000000004',task_id:'00000000-0000-4000-8000-000000000005'};
  const s=select(task,context,[sameName,task])!;
  expect(s.seed.row).toMatchObject({id,task_id:taskId,clock:'12:00',minutes:30,kind:'one_off',at:day+'T12:00:00.000Z'});expect(s.effort).toBe(2);
  expect(select(task,context,[sameName])).toBeNull();expect(select(task,context,[task,task])).toBeNull();
 });
 it('refuses old status, clock, revisions, missing kind, outside horizon and inconsistent date',()=>{
  for(const patch of [{status:'done' as const},{scheduled_at:day+'T13:00:00Z'},{schedule_time:'13:00'},{taskRevision:'new'},{occurrenceRevision:'new'},{duration_min:99},{important:false},{kind:undefined},{occurrence_date:'2027-01-10'}])expect(select({...task,...patch})).toBeNull();
  expect(selectTaskReminderRecord(context,[task],owner,today,zone,new Date('2026-12-24T00:00:01Z'))).toBeNull();
 });
 it('keeps a real routine occurrence and unresolved clock distinct, never invents instant',()=>{
  const t={...task,kind:'routine' as const,scheduled_at:null},c={...context,scheduled_at:null};
  expect(select(t,c)?.seed.row).toMatchObject({kind:'routine',at:null,clock:'12:00'});
 });
 it('validates exact current record details and owner after remote read',()=>{
  const s=select()!,record:ProjectTaskRecord={read:s.seed.selected,detail:{effort:2,important:true,minutes:30,clock:'12:00',at:day+'T12:00:00+00:00'}};
  expect(taskReminderRecordStillMatches(s,record,owner)).toBe(true);
  for(const p of [{clock:'12:10'},{at:day+'T12:10:00Z'},{effort:1},{important:false},{minutes:31}])expect(taskReminderRecordStillMatches(s,{...record,detail:{...record.detail!,...p}},owner)).toBe(false);
  expect(taskReminderRecordStillMatches(s,record,'another')).toBe(false);
  expect(taskReminderRecordStillMatches(s,{...record,read:{...record.read,current:{...record.read.current!,status:'done'}}},owner)).toBe(false);
 });
});
