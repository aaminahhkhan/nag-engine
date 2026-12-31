import {describe,it,expect} from 'vitest';
import {chatTaskReminderRead,explainTaskReminder,isPrivateTaskReminderQuestion,type ChatTaskReminderSource} from '../src/notifications/chatTaskReminderRead';
import type {TaskContext} from '../src/rules/types';
const today='2026-12-23',zone='Asia/Karachi',owner='own',now=new Date('2026-12-23T11:00:00Z');
const scope={owner,today,zone,now};
const task:TaskContext={id:'task1',occurrence_id:'occ1',title:'Read notes',occurrence_date:today,status:'pending',scheduled_time:'18:00:00',scheduled_at:'2026-12-23T13:00:00Z',duration_min:30};
const base:ChatTaskReminderSource={tasks:[task],state:{user_id:owner,timezone:zone,trust:20,level:1,nags_enabled:true},deviceAlert:true,accountEnabled:true};
const request={kind:'task' as const,title:'Read notes'};
describe('read-only task reminder diagnosis',()=>{
 it('recognizes exact natural questions, bounded dates and explicit settings, not mutations',()=>{
  expect(chatTaskReminderRead("Why didn't you remind me about Read notes?",today)).toEqual(request);
  expect(chatTaskReminderRead('Why did not I get a notification for Read notes on tomorrow?',today)).toEqual({...request,day:'2026-12-24'});
  expect(chatTaskReminderRead('Check reminder for "Read notes" on 2026-12-23',today)).toEqual({...request,day:today});
  expect(chatTaskReminderRead('Open reminder settings',today)).toEqual({kind:'settings'});
  expect(chatTaskReminderRead('Check reminder for my medication',today)).toEqual({kind:'private'});
  expect(isPrivateTaskReminderQuestion('Why didn’t you remind me about my supplements')).toBe(true);
  expect(chatTaskReminderRead('Check reminder for "my medication named example"; delete it',today)).toEqual({kind:'private'});
  expect(isPrivateTaskReminderQuestion('Check reminder for Read notes')).toBe(false);
  expect(chatTaskReminderRead('Check reminder for Read notes and delete it',today)).toEqual({kind:'clarify'});
  expect(chatTaskReminderRead('Check reminder for Read notes; create another',today)).toBeNull();
  expect(chatTaskReminderRead('Remind me to read notes',today)).toBeNull();
  expect(chatTaskReminderRead('Check reminder for Read notes on 2026-02-30',today)).toEqual({kind:'clarify'});
 });
 it('uses verified profile-zone clock, respects current account/device/quiet policy, does not promise delivery',()=>{
  const text=explainTaskReminder(request,base,scope);
  expect(text).toContain('18:00 is planned');expect(text).toContain('Check-in');expect(text).toContain('not proof of phone registration or delivery');
  expect(explainTaskReminder(request,{...base,state:{...base.state,nags_enabled:false},accountEnabled:false},scope)).toContain('Saved X reminders are off');
  expect(explainTaskReminder(request,{...base,state:{...base.state,nags_enabled:false},deviceAlert:false},scope)).toContain('paused on this device');
  expect(explainTaskReminder(request,{...base,state:{...base.state,nags_enabled:false},deviceAlert:null},scope)).toContain('isn’t verified');
  const quiet=explainTaskReminder(request,{...base,state:{...base.state,quiet_hours:{start:'17:00',end:'07:00'}}},scope);
  expect(quiet).toContain('18:00 falls in current quiet hours');expect(quiet).not.toContain('is planned by');
 });
 it('respects status and untimed/invalid/elapsed clocks without rewriting historical facts',()=>{
  for(const status of ['done','skipped'] as const)expect(explainTaskReminder(request,{...base,tasks:[{...task,status}]},scope)).toContain('marked '+status+' now');
  expect(explainTaskReminder(request,{...base,tasks:[{...task,scheduled_time:null,scheduled_at:null}]},scope)).toContain('no saved task clock');
  expect(explainTaskReminder(request,{...base,tasks:[{...task,scheduled_at:null}]},scope)).toContain('need review');
  expect(explainTaskReminder(request,{...base,tasks:[{...task,scheduled_at:'2026-12-23T14:00:00Z'}]},scope)).toContain('need review');
  expect(explainTaskReminder(request,{...base,tasks:[{...task,duration_min:null}]},scope)).toContain('no follow-up check-in');
  const past=explainTaskReminder(request,base,{...scope,now:new Date('2026-12-23T15:00:00Z')});
  expect(past).toContain('has passed');expect(past).not.toContain('is planned by');
 });
 it('does not guess between duplicate occurrences or report unavailable sources as missing',()=>{
  const duplicate={...task,id:'task2',occurrence_id:'occ2',occurrence_date:'2026-12-24',scheduled_at:'2026-12-24T13:00:00Z'};
  expect(explainTaskReminder(request,{...base,tasks:[task,duplicate]},scope)).toContain('More than one');
  expect(explainTaskReminder({...request,day:today},{...base,tasks:[task,duplicate]},scope)).toContain('18:00 is planned');
  expect(explainTaskReminder({...request,day:'2026-12-22'},base,scope)).toContain('can’t verify delivery');
  expect(explainTaskReminder(request,{...base,tasks:[]},scope)).toContain('couldn’t find');
  for(const s of [undefined,{...base,state:{...base.state,user_id:'other'}},{...base,tasks:[task,task]}])expect(explainTaskReminder(request,s,scope)).toContain('can’t verify your saved');
  expect(explainTaskReminder(request,base,{...scope,today:'2026-12-24'})).toContain('can’t verify your saved');
 });
});
