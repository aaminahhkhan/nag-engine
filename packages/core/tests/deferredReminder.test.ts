import {describe,expect,it} from 'vitest';
import {reconcileDeferredReminders,deferredReminderRelevant,taskDueDetector,taskReminderKey} from '../src/rules/detectors/taskDueDetector';
import {nagTargetStillRelevant} from '../src/home/nagPresentation';
import {DEFAULT_RULES_CONFIG} from '../src/rules/config';
import {XSessionController} from '../src/home/xSession';
import type {UserState,TaskContext} from '../src/rules/types';
const zone='Asia/Karachi',day='2026-12-23',state:UserState={trust:20,level:4,timezone:zone,nags_enabled:true,intensity:2};
const task:TaskContext={id:'a-task',occurrence_id:'a-occ-23',title:'Read chapter',occurrence_date:day,scheduled_at:day+'T07:00:00Z',duration_min:20,status:'pending'};
const at=(clock:string)=>new Date(day+'T'+clock+':00Z');
const record=(t=task,when=at('07:01'))=>reconcileDeferredReminders([],[t],when,zone,true);
describe('foreground protected task reminder reconciliation',()=>{
 it('holds exact observed start, offers honest delayed start after the five-minute window and preserves normal priority/receipt',()=>{
   const queue=record();expect(queue).toHaveLength(1);expect(queue[0]).toMatchObject({key:taskReminderKey(task,at('07:00').getTime()),phase:'at_time',day,zone});
   expect(taskDueDetector([],state,at('07:08'),DEFAULT_RULES_CONFIG,{tasks:[task],task_snapshot_authoritative:true})).toHaveLength(0);
   const c=new XSessionController();
   const nag=c.evaluateDueTasks({now:at('07:08'),screen:'home',state,tasks:[task],authoritativeTasks:true,deferredTaskReminders:queue});
   expect(nag?.rule_id).toBe('B1_task_due_at_time');expect(nag?.deferred_task_reminder).toEqual(queue[0]);
   expect(nag?.line_id).toContain('B1_deferred_start');expect(nagTargetStillRelevant(nag!,[task],[],at('07:09'),zone)).toBe(true);
   c.confirmNagDelivered(nag!,'test-receipt');
   expect(reconcileDeferredReminders(queue,[task],at('07:09'),zone,false,c.getRuleHistory())).toEqual([]);
   expect(c.evaluateDueTasks({now:at('07:09'),screen:'home',state,tasks:[task],authoritativeTasks:true,deferredTaskReminders:queue})?.rule_id).not.toBe('B1_task_due_at_time');
 });
 it('never delivers an old start after the real check-in is due, records latest observed phase only',()=>{
   const queued=record();const next=reconcileDeferredReminders(queued,[task],at('07:26'),zone,true);
   expect(next).toHaveLength(1);expect(next[0].phase).toBe('unmarked_grace_passed');
   expect(deferredReminderRelevant(queued[0],task,at('07:26'),zone)).toBe(false);
   const c=new XSessionController(),nag=c.evaluateDueTasks({now:at('07:33'),screen:'home',state,tasks:[task],authoritativeTasks:true,deferredTaskReminders:next});
   expect(nag?.rule_id).toBe('B1_task_due_unmarked');expect(nag?.line_id).toContain('B1_deferred_checkin');
   expect(nagTargetStillRelevant(nag!,[{...task,duration_min:30}],[],at('07:33'),zone)).toBe(false);
 });
 it('drops completed, skipped, moved, removed, previous-day, wrong-zone, replaced occurrence and expired phases',()=>{
   const queue=record();
   for(const updated of [{...task,status:'done' as const},{...task,status:'skipped' as const},{...task,scheduled_at:day+'T08:00:00Z'},{...task,occurrence_id:'b'},{...task,occurrence_date:'2026-12-22'}])
     expect(reconcileDeferredReminders(queue,[updated],at('07:09'),zone,false)).toEqual([]);
   expect(reconcileDeferredReminders(queue,[],at('07:09'),zone,false)).toEqual([]);
   expect(reconcileDeferredReminders(queue,[task],at('07:09'),'UTC',false)).toEqual([]);
   expect(reconcileDeferredReminders(queue,[task],new Date('2026-12-24T07:01:00Z'),zone,true)).toEqual([]);
   const noDuration={...task,duration_min:null};
   expect(reconcileDeferredReminders(record(noDuration),[noDuration],at('07:35'),zone,false)).toEqual([]);
   expect(reconcileDeferredReminders([],[task],at('07:09'),zone,true)).toEqual([]); // no observed due phase
 });
 it('does not create a stale extra notification if the normal window is still open, excludes unscheduled/unknown owner rows',()=>{
   const queue=record();
   const signal=taskDueDetector([],state,at('07:02'),DEFAULT_RULES_CONFIG,{tasks:[task],deferred_task_reminders:queue})[0];
   expect(signal.data.deferred_task_reminder).toBeUndefined();
   expect(record({...task,occurrence_id:undefined})).toEqual([]);
   expect(record({...task,scheduled_at:null})).toEqual([]);
 });
 it('retains exact phase if delivery is provisional then refused, prioritizes timely starts and honors daily cap',()=>{
   const a=record(),b={...task,id:'b-task',occurrence_id:'b-occ',scheduled_at:day+'T07:08:00Z'};
   const c=new XSessionController(),now=at('07:09');
   let nag=c.evaluateDueTasks({now,screen:'home',state,tasks:[task,b],authoritativeTasks:true,deferredTaskReminders:a});
   expect(nag?.task_id).toBe('b-task');
   c.discardUndeliveredNag(nag!);
   nag=c.evaluateDueTasks({now,screen:'home',state,tasks:[task],authoritativeTasks:true,deferredTaskReminders:a});
   expect(nag?.task_id).toBe(task.id);
   c.discardUndeliveredNag(nag!);
   expect(reconcileDeferredReminders(a,[task],now,zone,false,c.getRuleHistory())).toEqual(a);
   c.hydrateFromServer({now,ruleHistory:Array.from({length:4},(_,index)=>({rule_id:'B1_task_due_at_time',
     reminder_key:'another-'+index,fired_at:at('06:0'+index)}))});
   expect(c.evaluateDueTasks({now,screen:'home',state,tasks:[task],authoritativeTasks:true,deferredTaskReminders:a})?.rule_id).not.toBe('B1_task_due_at_time');
 });
});
