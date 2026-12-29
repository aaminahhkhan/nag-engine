import {describe,it,expect} from 'vitest';
import {makeQuietPause,encodeQuietPause,readQuietPause,quietPausePhase,quietPauseRemaining,quietPauseAllowsRule,chatQuietPauseIntent,canShowInAppNag,XSessionController,accountOwnerForStorageKey,accountKeysForDeletion,archiveDeviceKeys,type UserState,type TaskContext} from '../src';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const t=Date.parse('2026-12-23T11:00:00Z');
describe('explicit device-local quiet break',()=>{
 it('round trips only a bounded selected duration and expires on elapsed real time',()=>{
  for(const minutes of [15,30,60] as const){
   const rec=makeQuietPause(A,minutes,t)!;
   expect(rec.until-rec.startedAt).toBe(minutes*60_000);
   expect(readQuietPause(encodeQuietPause(A,rec),A)).toEqual(rec);
   expect(quietPausePhase(rec,t)).toBe('active');
   expect(quietPauseRemaining(rec,t)).toBe(minutes);
   expect(quietPauseRemaining(rec,rec.until-1)).toBe(1);
   expect(quietPausePhase(rec,rec.until)).toBe('expired');
   expect(quietPauseRemaining(rec,rec.until)).toBe(0);
   expect(quietPausePhase(rec,t-1)).toBe('clock-changed');
  }
  expect(readQuietPause(null,A)).toBeNull();
  expect(readQuietPause(encodeQuietPause(A,null),A)).toBeNull();
  expect(quietPausePhase(null,t)).toBe('idle');
  expect(makeQuietPause(A,10 as 15,t)).toBeNull();
  expect(makeQuietPause('',30,t)).toBeNull();
 });
 it('rejects foreign, corrupted, arbitrary long and extra-field records without guessing',()=>{
  const rec=makeQuietPause(A,30,t)!;
  expect(()=>readQuietPause(encodeQuietPause(A,rec),B)).toThrow();
  for(const raw of ['{invalid',JSON.stringify({...rec,until:t+2*60*60_000}),JSON.stringify({...rec,startedAt:null}),JSON.stringify({...rec,version:2}),JSON.stringify({...rec,metadata:'extra'})])expect(()=>readQuietPause(raw,A)).toThrow();
  expect(()=>encodeQuietPause(A,{...rec,owner:B})).toThrow();
 });
 it('recognizes explicit requests as reviews, never normal tasks or arbitrary timings',()=>{
  expect(chatQuietPauseIntent('Pause X for 30 minutes')).toEqual({kind:'open',minutes:30});
  expect(chatQuietPauseIntent('Please mute X for an hour.')).toEqual({kind:'open',minutes:60});
  expect(chatQuietPauseIntent('Take a quiet break from X')).toEqual({kind:'open'});
  expect(chatQuietPauseIntent('Resume X')).toEqual({kind:'open'});
  expect(chatQuietPauseIntent('Pause X for 2 minutes')).toEqual({kind:'clarify'});
  for(const text of ['I have 30 minutes free','Pause my medication','Mute phone alerts','Remember for study: mute X','Pause X for 30 minutes; create task'])expect(chatQuietPauseIntent(text),text).toBeNull();
 });
 it('pauses unsolicited rule presentation but not direct user pokes or lock feedback, without changing account reminder state',()=>{
  const state:UserState={trust:20,level:1,nags_enabled:true,timezone:'UTC',gender:'unset'};
  const now=new Date(t),tasks:TaskContext[]=[{id:'task',title:'Actual task',occurrence_id:'occ',occurrence_date:'2026-12-23',scheduled_at:now.toISOString(),duration_min:20,status:'pending'}];
  const controller=new XSessionController({randomFn:()=>0}),nag=controller.evaluateDueTasks({state,now,screen:'home',tasks})!;
  const context={state,screen:'home',now,foreground:true,suspended:false,cooldown:false};
  expect(nag.rule_id).toBe('B1_task_due_at_time');
  expect(canShowInAppNag({...context,nag})).toBe(true);
  expect(canShowInAppNag({...context,nag,inAppPaused:true})).toBe(false);
  expect(canShowInAppNag({...context,inAppPaused:true})).toBe(false);
  controller.discardUndeliveredNag(nag);expect(controller.getRuleHistory()).toHaveLength(0);
  const poke=controller.recordPoke({state,now,screen:'home',tasks,directOnly:true})!;
  expect(quietPauseAllowsRule(poke.rule_id)).toBe(true);
  expect(quietPauseAllowsRule('D1_toggle_loop')).toBe(true);
  expect(quietPauseAllowsRule('H2_return_after_absence')).toBe(false);
  expect(canShowInAppNag({...context,nag:poke,inAppPaused:true})).toBe(true);
  expect(canShowInAppNag({...context,nag:poke,inAppPaused:true,state:{...state,nags_enabled:false}})).toBe(false);
  expect(state.nags_enabled).toBe(true);
 });
 it('exports and removes only the exact current owner local preference',()=>{
  const a='@lifequest/in-app-quiet-pause/v1/'+A,b='@lifequest/in-app-quiet-pause/v1/'+B;
  expect(accountOwnerForStorageKey(a)).toBe(A);
  expect(accountKeysForDeletion(A,[a,b,a+'/unexpected'])).toEqual([a]);
  expect(archiveDeviceKeys(A,'device-plans',[a,b,a+'/unexpected'])).toEqual([a]);
  expect(archiveDeviceKeys(A,'device-room',[a,b])).toEqual([]);
 });
});
