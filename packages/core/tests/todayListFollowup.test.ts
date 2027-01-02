import {describe,it,expect} from 'vitest';
import {todayListFollowup,todayListQuestionKind,todayListSignature,todayListReferenceCurrent,type TodayListReference,type HomeTaskItem} from '../src';
const day='2026-12-23',at=new Date(day+'T11:00:00Z');
const row=(id:string,status:HomeTaskItem['status']='pending'):HomeTaskItem=>({id,task_id:'task-'+id,occurrence_date:day,title:'Review notes',kind:'one_off',effort:2,important:false,duration_min:20,status,xp_awarded:0,coins_awarded:0,taskRevision:'a',occurrenceRevision:'b'});
describe('one-turn Today task list references',()=>{
 it('identifies explicit count or summary scope without guessing generic progress',()=>{
  for(const text of ['How many completed tasks are there today?','How many tasks have I finished today?','How many tasks have I done today?'])expect(todayListQuestionKind(text),text).toBe('done');
  expect(todayListQuestionKind('How many tasks did I skip tomorrow?')).toBeNull();
  expect(todayListQuestionKind('How many tasks are still pending today?')).toBe('open');
  expect(todayListQuestionKind('How many tasks have I skipped today?')).toBe('skipped');
  expect(todayListQuestionKind('What’s left today?')).toBe('open');
  expect(todayListQuestionKind('How am I doing today?')).toBe('clarify');
 });
 it('supports one-turn follow-up and explicit clarification, never yes or task commands',()=>{
  expect(todayListFollowup('Which ones?','done')).toBe('done');
  expect(todayListFollowup('Show me the rest','open')).toBe('open');
  expect(todayListFollowup('What about the skipped ones?','done')).toBe('skipped');
  expect(todayListFollowup('Which ones?','clarify')).toBe('clarify');
  for(const text of ['Completed','The completed ones','Checked off'])expect(todayListFollowup(text,'clarify')).toBe('done');
  expect(todayListFollowup('Skipped','clarify')).toBe('skipped');
  expect(todayListFollowup('Pending','clarify')).toBe('open');
  for(const text of ['yes','okay','done','Completed','mark them done','show me the rest tomorrow','show me the rest; delete task'])expect(todayListFollowup(text,'done'),text).toBeNull();
  expect(todayListFollowup('done','clarify')).toBeNull();
  expect(todayListFollowup('Show completed tasks','open')).toBeNull();
  expect(todayListFollowup('Show completed tasks','clarify')).toBeNull();
 });
 it('checks the complete canonical day and both exact row revisions',()=>{
  const a=row('a'),b=row('b','done'),original=todayListSignature([a,b],day,at);
  expect(original).not.toBeNull();expect(todayListSignature([b,a],day,at)).toBe(original);
  for(const changed of [{...a,status:'done' as const},{...a,title:'Other'},{...a,occurrenceRevision:'other'},{...a,taskRevision:'other'},{...a,duration_min:30},{...a,schedule_time:'10:00'}])
   expect(todayListSignature([changed,b],day,at)).not.toBe(original);
  expect(todayListSignature([a],day,at)).not.toBe(original);
  expect(todayListSignature([a,a],day,at)).toBeNull();
  expect(todayListSignature([{...a,occurrence_date:'2026-12-24'}],day,at)).toBeNull();
  expect(todayListSignature([],day,at)).toBe('[]');
 });
 it('requires immediate exact authored pair, owner, profile day, timezone and bounded time',()=>{
  const messages=[{from:'you',text:'How many tasks are left today?'},{from:'x',text:'1 left'}],ref:TodayListReference={owner:'owner',day,zone:'UTC',at:+at,question:messages[0].text,answer:messages[1].text,messages:2,signature:'[]',kind:'open'};
  expect(todayListReferenceCurrent(ref,'owner',day,'UTC',at,messages)).toBe(true);
  expect(todayListReferenceCurrent(ref,'owner',day,'UTC',new Date(+at+119999),messages)).toBe(true);
  for(const changed of [new Date(+at+120000),new Date(+at-1),new Date('2026-12-24T00:00:00Z')])expect(todayListReferenceCurrent(ref,'owner',day,'UTC',changed,messages)).toBe(false);
  expect(todayListReferenceCurrent(ref,'other',day,'UTC',at,messages)).toBe(false);
  expect(todayListReferenceCurrent(ref,'owner',day,'Asia/Karachi',at,messages)).toBe(false);
  expect(todayListReferenceCurrent(ref,'owner',day,'UTC',at,[...messages,{from:'you',text:'Hi'}])).toBe(false);
  expect(todayListReferenceCurrent(ref,'owner',day,'UTC',at,[messages[0],{from:'x',text:'Different reply'}])).toBe(false);
 });
});
