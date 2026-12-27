import {describe,it,expect} from 'vitest';
import {RulesEngine,XSessionController,profileDayKey,inspectTeaseFatigue,canShowInAppNag,nagTargetStillRelevant,type UserState,type TaskContext,type PrayerContext} from '../src';
const state:UserState={trust:20,level:1,nags_enabled:true,timezone:'Asia/Karachi',gender:'unset'};
const t=(id:string,at:string,day='2026-12-23'):TaskContext=>({id,occurrence_id:id,title:id,scheduled_at:at,occurrence_date:day,status:'pending',duration_min:20});
describe('nag correctness at real profile boundaries',()=>{
 it('uses the profile local day for caps even across UTC day boundaries',()=>{
   const engine=new RulesEngine({randomFn:()=>0});
   const now=new Date('2026-12-23T00:02:00Z');
   const task=t('Read','2026-12-23T00:00:00Z');
   const history=[0,1,2,3].map(i=>({rule_id:'B1_task_due_at_time',fired_at:new Date('2026-12-22T19:00:00Z'.replace('19:00','19:0'+i))}));
   expect(profileDayKey(history[0].fired_at,state.timezone)).toBe('2026-12-23');
   expect(engine.evaluate({events:[],state,now,context:{tasks:[task],rule_history:history}})).toBeNull();
   // New local day at 19:00 UTC; old day's four receipts must not leak into it.
   const newNow=new Date('2026-12-23T19:02:00Z');
   expect(engine.evaluate({events:[],state,now:newNow,context:{tasks:[t('New','2026-12-23T19:00:00Z','2026-12-24')],rule_history:history}})?.rule_id).toBe('B1_task_due_at_time');
 });
 it('groups fatigue days in the profile zone, not the UTC calendar',()=>{
   const now=new Date('2026-12-23T08:00:00Z');
   const events=Array.from({length:10},(_,i)=>({type:'x_poked',occurred_at:new Date('2026-12-22T23:59:55Z').getTime()+i*1000})).map(e=>({...e,occurred_at:new Date(e.occurred_at).toISOString()}));
   expect(inspectTeaseFatigue(events,now,'Asia/Karachi').teasingDaysCount).toBe(1);
   expect(inspectTeaseFatigue(events,now,'UTC').teasingDaysCount).toBe(0);
 });
 it('persists the exact prayer/date and never replays early marks on periodic ticks',()=>{
   const now=new Date('2026-12-23T10:30:00Z');
   const prayers:PrayerContext[]=[{id:'p1',prayer:'fajr',occurrence_date:'2026-12-23',window_start:'2026-12-23T00:00:00Z',window_end:'2026-12-23T10:00:00Z',status:'pending'}];
   const controller=new XSessionController({randomFn:()=>0});
   const nag=controller.evaluateDueTasks({now,state,screen:'home',tasks:[],prayers});
   expect(nag).toMatchObject({rule_id:'E3_prayer_window_passed',prayer:'fajr',prayer_date:'2026-12-23'});
   const reopened=new XSessionController({randomFn:()=>0});
   reopened.hydrateFromServer({now,events:[{type:'nag_shown',occurred_at:now.toISOString(),payload:{rule_id:nag!.rule_id,prayer:nag!.prayer,prayer_date:nag!.prayer_date,reminder_key:nag!.reminder_key}}]});
   expect(reopened.evaluateDueTasks({now:new Date(now.getTime()+120000),state,screen:'home',tasks:[],prayers})).toBeNull();
   const attempted=new XSessionController({randomFn:()=>0});
   expect(attempted.recordEarlyPrayerMark({prayer:'isha',now,state,screen:'home',tasks:[]})).not.toBeNull();
   expect(attempted.evaluateDueTasks({now:new Date(now.getTime()+1000),state,screen:'home',tasks:[],prayers:[]})).toBeNull();
 });
 it('does not spend a reminder receipt on a rejected candidate; delivered receipts cannot be discarded',()=>{
   const now=new Date('2026-12-23T10:02:00Z'),tasks=[t('Read','2026-12-23T10:00:00Z')];
   const c=new XSessionController({randomFn:()=>0});
   const candidate=c.evaluateDueTasks({now,state,screen:'chat',tasks})!;
   c.discardUndeliveredNag(candidate);
   const stillDue=c.evaluateDueTasks({now,state,screen:'home',tasks})!;
   expect(stillDue.rule_id).toBe(candidate.rule_id);
   const actual=new Date(now.getTime()+2500);
   expect(c.confirmNagDelivered(stillDue,'exact-confirmed-claim',actual)).toEqual(actual);c.discardUndeliveredNag(stillDue);
   expect(c.getRuleHistory()[0].fired_at).toEqual(actual);
   expect(c.evaluateDueTasks({now:actual,state,screen:'home',tasks})).toBeNull();
 });
 it('skips an externally reserved phase without using a dialogue receipt or hiding other tasks',()=>{
   const now=new Date('2026-12-23T10:02:00Z'),tasks=[t('First','2026-12-23T10:00:00Z'),t('Second','2026-12-23T10:01:00Z')];
   const c=new XSessionController({randomFn:()=>0});
   const first=c.evaluateDueTasks({now,state,screen:'home',tasks})!;
   c.discardUndeliveredNag(first);
   expect(c.getRuleHistory()).toHaveLength(0);
   const second=c.evaluateDueTasks({now,state,screen:'home',tasks,excludedPassiveClaims:[{rule_id:first.rule_id,reminder_key:first.reminder_key}]})!;
   expect(second.task_id).not.toBe(first.task_id);
   c.discardUndeliveredNag(second);
   expect(c.evaluateDueTasks({now,state,screen:'home',tasks,excludedPassiveClaims:[{rule_id:first.rule_id}]})).toBeNull();
   expect(c.getRuleHistory()).toHaveLength(0);
 });
 it('guards presentation across off, quiet, protected surfaces, completion, moves and expired windows',()=>{
   const now=new Date('2026-12-23T10:02:00Z'),tasks=[t('Read','2026-12-23T10:00:00Z')];
   const c=new XSessionController({randomFn:()=>0}),nag=c.evaluateDueTasks({now,state,screen:'home',tasks})!;
   const context={state,screen:'home',now,foreground:true,suspended:false,cooldown:false,nag};
   expect(canShowInAppNag(context)).toBe(true);
   for(const patch of [{foreground:false},{suspended:true},{cooldown:true},{screen:'help'},{state:{...state,nags_enabled:false}},{state:{...state,quiet_hours:{start:'14:00',end:'16:00'}}}])expect(canShowInAppNag({...context,...patch})).toBe(false);
   expect(nagTargetStillRelevant(nag,tasks,[],now,state.timezone)).toBe(true);
   expect(nagTargetStillRelevant(nag,[{...tasks[0],status:'done'}],[],now,state.timezone)).toBe(false);
   expect(nagTargetStillRelevant(nag,[{...tasks[0],scheduled_at:'2026-12-23T11:00:00Z'}],[],now,state.timezone)).toBe(false);
   expect(nagTargetStillRelevant(nag,tasks,[],new Date('2026-12-23T10:06:00Z'),state.timezone)).toBe(false);
 });
});

describe('no false accusations, meaningful overdue and safeguards independent of dialogue',()=>{
 it('overdue keeps long scheduled blocks clear, recognizes a lone important/ordinary task and names it',()=>{
   const engine=new RulesEngine({randomFn:()=>0});
   const now=new Date('2026-12-23T10:00:00Z');
   const canonical=(title:string,instant:string,n:number)=>({...t(title,instant),id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),occurrence_id:'00000000-0000-4000-8000-'+String(n+100).padStart(12,'0'),task_revision:'00000000-0000-4000-8000-'+String(n+200).padStart(12,'0'),occurrence_revision:'00000000-0000-4000-8000-'+String(n+300).padStart(12,'0')});
   const base={current_screen:'home',task_snapshot_authoritative:true,overdue_protected_ready:true};
   const normal=canonical('Essay','2026-12-23T08:50:00Z',1);
   expect(engine.evaluate({events:[],state,now,context:{...base,tasks:[normal]}})).toBeNull();
   const important={...canonical('Exam','2026-12-23T08:20:00Z',2),important:true};
   const nag=engine.evaluate({events:[],state,now,context:{...base,tasks:[important]}});
   expect(nag?.rule_id).toBe('B2_tasks_piling_up');
   expect(nag?.beats[0].text).toContain('Exam');
   expect(engine.evaluate({events:[],state,now,context:{...base,tasks:[{...canonical('Gym','2026-12-23T07:50:00Z',3),duration_min:30}]}})?.rule_id).toBe('B2_tasks_piling_up');
 });
 it('six real reversals still lock marking while nags are off; unrelated tasks are not locked',()=>{
   const now=Date.parse('2026-12-23T10:00:00Z'),c=new XSessionController({randomFn:()=>0});
   const off={...state,nags_enabled:false};
   for(let i=0;i<6;i++){
     const result=c.recordTaskToggle({taskId:'a',occurrenceId:'oa',taskTitle:'A',nextStatus:i%2?'done':'pending',now:new Date(now+i*1000),screen:'home',state:off,tasks:[]});
     if(i===5){expect(result.nag).toBeNull();expect(result.requiresUnmark).toBe(true);}
   }
   expect(c.isTaskLocked('a',new Date(now+7000))).toBe(true);
   const other=c.recordTaskToggle({taskId:'b',occurrenceId:'ob',taskTitle:'B',nextStatus:'done',now:new Date(now+7000),screen:'home',state,tasks:[]});
   expect(other.lockedUntil).toBeNull();expect(other.requiresUnmark).toBe(false);
 });
 it('does not issue idle teasing shutdown for one old poke or real recently completed work',()=>{
   const engine=new RulesEngine({randomFn:()=>0}),now=new Date('2026-12-23T10:10:00Z');
   const events=[{type:'app_opened',occurred_at:'2026-12-23T10:00:00Z'},{type:'x_poked',occurred_at:'2026-12-23T10:01:00Z'}];
   const result=engine.evaluate({events,state,now,context:{current_screen:'home',tasks:[{id:'work',title:'Read',status:'pending'}]}});
   expect(result?.rule_id).not.toBe('A3_idle_teasing_close');
   const continued=[...events,...[6,7,8].map(m=>({type:'x_poked',occurred_at:'2026-12-23T10:0'+m+':00Z'}))];
   expect(engine.evaluate({events:continued,state,now,context:{current_screen:'home',tasks:[{id:'work',title:'Read',status:'pending'}]}})?.rule_id).toBe('A3_idle_teasing_close');
   expect(engine.evaluate({events:[...continued,{type:'task_completed',payload:{task_id:'a'},occurred_at:'2026-12-23T10:09:00Z'}],state,now,context:{current_screen:'home',tasks:[{id:'work',title:'Read',status:'pending'}]}})?.rule_id).not.toBe('A3_idle_teasing_close');
 });
});

it('treats user-authored task names as literal text, not replacement or beat commands',()=>{
 const now=new Date('2026-12-23T10:02:00Z'),title='Write $& {prayer} (beat 2)';
 const engine=new RulesEngine({randomFn:()=>0});
 const nag=engine.evaluate({events:[],state,now,context:{tasks:[{...t('id','2026-12-23T10:00:00Z'),title}]}});
 expect(nag?.beats).toHaveLength(1);expect(nag?.beats[0].text).toContain(title);
});

it('trusts a freshly reconciled pending occurrence over an older completion event, not an unverified snapshot',()=>{
 const engine=new RulesEngine({randomFn:()=>0}),now=new Date('2026-12-23T10:02:00Z'),task=t('read','2026-12-23T10:00:00Z');
 const events=[{type:'task_completed',payload:{task_id:'read',occurrence_id:'read'},occurred_at:'2026-12-23T09:50:00Z'}];
 expect(engine.evaluate({events,state,now,context:{tasks:[task]}})).toBeNull();
 expect(engine.evaluate({events,state,now,context:{tasks:[task],task_snapshot_authoritative:true}})?.rule_id).toBe('B1_task_due_at_time');
});

it('never uses already-served teasing to start another X cooldown',()=>{
  const now=new Date('2026-12-23T10:00:00Z'),c=new XSessionController({randomFn:()=>0});
  for(let i=0;i<17;i++)c.recordPokeBurst({taps:[new Date(now.getTime()+i*100)],now:new Date(now.getTime()+i*100),screen:'home',state,tasks:[]});
  const start=new Date(now.getTime()+2000),end=new Date(start.getTime()+30000);
  expect(c.shouldTriggerShutdown(start)).toBe(true);
  c.recordShutdownReceipt('receipt',start.toISOString(),end.toISOString());c.setCooldownUntil(end);
  const after=new Date(end.getTime()+1000);
  expect(c.getCooldownUntil(after)).toBeNull();
  expect(c.shouldTriggerShutdown(after)).toBe(false);
  c.recordPokeBurst({taps:[after],now:after,screen:'home',state,tasks:[]});
  expect(c.shouldTriggerShutdown(after)).toBe(false);
  // Genuine new repeated teasing can trigger a later tier.
  const later=new Date(after.getTime()+2000);
  c.recordPokeBurst({taps:Array.from({length:17},(_,i)=>new Date(after.getTime()+100+i*100)),now:later,screen:'home',state,tasks:[]});
  expect(c.shouldTriggerShutdown(later)).toBe(true);
  const reload=new XSessionController({randomFn:()=>0});
  reload.hydrateFromServer({now:after,events:[...c.getEvents()],cooldownUntil:null});
  expect(reload.shouldTriggerShutdown(after)).toBe(false);
});
it('clears a locally stale X countdown after an authoritative unlock',()=>{
 const now=new Date('2026-12-23T10:00:00Z'),c=new XSessionController();
 c.setCooldownUntil(new Date(now.getTime()+60000));
 c.hydrateFromServer({now,cooldownUntil:undefined});
 expect(c.getCooldownUntil(now)).not.toBeNull();
 c.hydrateFromServer({now,cooldownUntil:null});
 expect(c.getCooldownUntil(now)).toBeNull();
});
