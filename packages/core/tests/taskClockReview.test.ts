import {describe,it,expect} from 'vitest';
import {agendaTimeline,taskClockNeedsReview,todayChatReply,previewAgendaDay,type HomeTaskItem} from '../src';
describe('unresolved saved task clock',()=>{
 const task:HomeTaskItem={id:'r',task_id:'routine',title:'Study',kind:'routine',effort:2,important:false,
  schedule_time:'02:30:00',scheduled_at:null,duration_min:20,occurrence_date:'2027-03-14',status:'pending',xp_awarded:0,coins_awarded:0};
 it('is visible but cannot be treated as a timed or flexible appointment',()=>{
  expect(taskClockNeedsReview(task)).toBe(true);
  const [row]=agendaTimeline([task],[],[],task.occurrence_date,'America/New_York');
  expect(row).toMatchObject({time:null,clockNeedsReview:true,detail:'Routine · Time needs review; no alarm'});
  expect(todayChatReply('today_plan',[task],new Date('2027-03-14T05:00:00Z'),[])).toContain('time needs review (no alarm)');
  expect(previewAgendaDay([task],new Date('2027-03-14T05:00:00Z'),'America/New_York').needsDetails).toHaveLength(1);
  expect(taskClockNeedsReview({...task,scheduled_at:'2027-03-14T14:00:00Z'})).toBe(false);
  expect(taskClockNeedsReview({...task,schedule_time:null})).toBe(false);
  expect(taskClockNeedsReview({...task,status:'done'})).toBe(false);
 });
});
