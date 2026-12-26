import {describe,it,expect} from 'vitest';
import {makePassiveNagClaim,parsePassiveNagClaimReceipt,requiresPassiveNagClaim} from '../src/home/passiveNagClaim';
import type {Nag} from '../src/rules/types';
const owner='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',task='00000000-0000-4000-8000-000000000003',occurrence='00000000-0000-4000-8000-000000000004';
const zone='Asia/Karachi',now=new Date('2026-12-24T04:00:00Z'),day='2026-12-24';
const key=JSON.stringify([task,occurrence,now.getTime()]);
const nag:Nag={speaker:'X',delivery:'bubble',rule_id:'B1_task_due_at_time',task_id:task,reminder_key:key,beats:[{text:'Private title',delay_ms:0}]};
describe('passive nag claim identity',()=>{
 it('binds exact scheduled occurrence, profile day and phase without dialogue',()=>{
  const r=makePassiveNagClaim(nag,owner,id,now,zone)!;
  expect(r.target).toEqual({kind:'task',task_id:task,occurrence_id:occurrence,start_ms:now.getTime(),deferred:false});
  expect(r.day).toBe(day);expect(JSON.stringify(r)).not.toContain('Private title');
  expect(makePassiveNagClaim({...nag,task_id:occurrence},owner,id,now,zone)).toBeNull();
  expect(makePassiveNagClaim({...nag,reminder_key:JSON.stringify([task,day,now.getTime()])},owner,id,now,zone)).toBeNull();
  expect(makePassiveNagClaim(nag,owner,id,now,'not/a/zone')).toBeNull();
  expect(makePassiveNagClaim(nag,owner,id,new Date('2026-12-25'),zone)).toBeNull();
 });
 it('validates the held phase independently of its current display window',()=>{
  const deferred={key,day,zone,phase:'at_time' as const,dueAt:now.getTime(),expiresAt:now.getTime()+30*60_000};
  expect(makePassiveNagClaim({...nag,deferred_task_reminder:deferred},owner,id,now,zone)?.target).toMatchObject({deferred:true});
  expect(makePassiveNagClaim({...nag,deferred_task_reminder:{...deferred,phase:'unmarked_grace_passed'}},owner,id,now,zone)).toBeNull();
 });
 it('does not gate deliberate pokes or protective toggles',()=>{
  expect(requiresPassiveNagClaim('A1_poke_angry')).toBe(false);
  expect(requiresPassiveNagClaim('D1_toggle_loop')).toBe(false);
  expect(makePassiveNagClaim({...nag,rule_id:'A1_poke_angry'},owner,id,now,zone)).toBeNull();
 });
 it('validates daily reviews and fails closed on malformed or mismatched counts',()=>{
  const review={day,zone,clock:'09:00',at:now.getTime()};
  const evening:Nag={...nag,rule_id:'B3_evening_review',reminder_key:'evening-review/'+day,evening_target:{...review,total:4,pending:2}};
  expect(makePassiveNagClaim(evening,owner,id,now,zone)?.target).toEqual({kind:'evening',clock:'09:00',at_ms:now.getTime(),total:4,pending:2});
  expect(makePassiveNagClaim({...evening,evening_target:{...review,total:4,pending:1}},owner,id,now,zone)).toBeNull();
  expect(makePassiveNagClaim({...nag,rule_id:'B6_morning_review',morning_target:review,reminder_key:'morning-review/'+day},owner,id,now,zone)?.target.kind).toBe('morning');
 });
 it('binds a fresh exact canonical repeated move, never its title or dialogue',()=>{
  const event='00000000-0000-4000-8000-000000000005',target=Date.parse('2026-12-25T04:00:00Z');
  const moved:Nag={...nag,rule_id:'B5_repeated_move',reminder_key:'move/'+event,move_target:{taskId:task,occurrenceId:occurrence,day:'2026-12-25',scheduledAt:target,at:now.getTime()-500}};
  expect(makePassiveNagClaim(moved,owner,id,now,zone)?.target).toEqual({kind:'move',task_id:task,occurrence_id:occurrence,event_id:event,target_day:'2026-12-25',target_ms:target,event_ms:now.getTime()-500});
  expect(makePassiveNagClaim({...moved,reminder_key:'move/not-an-id'},owner,id,now,zone)).toBeNull();
  expect(makePassiveNagClaim({...moved,task_id:occurrence},owner,id,now,zone)).toBeNull();
  expect(makePassiveNagClaim(moved,owner,id,new Date(now.getTime()+90_000),zone)).toBeNull();
  expect(makePassiveNagClaim({...moved,move_target:{...moved.move_target!,day}},owner,id,now,zone)).toBeNull();
 });
 it('accepts only exact receipt identity; duplicate is not a claimed outcome',()=>{
  const r=makePassiveNagClaim(nag,owner,id,now,zone)!;
  const receipt={...r,outcome:'claimed'};
  expect(parsePassiveNagClaimReceipt(receipt,r)).toBe('claimed');
  expect(parsePassiveNagClaimReceipt({...receipt,owner_id:task},r)).toBeNull();
  expect(parsePassiveNagClaimReceipt({...receipt,claim_id:task},r)).toBeNull();
  expect(parsePassiveNagClaimReceipt({...receipt,reminder_key:'different'},r)).toBeNull();
  expect(parsePassiveNagClaimReceipt({...receipt,target:{...r.target,deferred:true}},r)).toBeNull();
  expect(parsePassiveNagClaimReceipt({...receipt,outcome:'already_claimed'},r)).toBe('already_claimed');
  expect(parsePassiveNagClaimReceipt(null,r)).toBeNull();
 });
});
