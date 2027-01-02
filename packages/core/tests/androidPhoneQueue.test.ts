import {describe,it,expect} from 'vitest';
import {inspectAndroidPhoneQueue,pausedQueuedPhoneAlerts,profileDayKey,type DeviceAlertPreferences} from '../src';
const now=new Date('2026-12-23T11:00Z'),at=Date.parse('2026-12-23T12:00Z'),day='2026-12-23',zone='UTC';
const request=(identifier:string,data:Record<string,unknown>,value=at)=>({identifier,content:{data,title:'SECRET TITLE',body:'SECRET BODY'},trigger:{type:'date',repeats:false,value,channelId:'task-reminders'}});
const task=(owner='A',id='one',start=at,beat:1|2=1,alarm=start)=>request('task_occurrence:'+id+'_beat'+beat,{kind:'task-reminder',owner,taskId:'task-secret',occurrenceId:id,day:profileDayKey(new Date(start),zone),zone,startsAt:start,atMs:alarm,beat,lifeQuestAtMs:alarm},alarm);
const study=(owner='A',alarm=at)=>request('lq-study:'+JSON.stringify([owner,'secret-card','secret-session',alarm,'moss']),{kind:'study-reminder'},alarm);
const care=(owner='A',alarm=at)=>request('lq-protected:'+JSON.stringify([owner,'secret-window',day,'12:00',zone,alarm]),{kind:'protected-reminder',owner,windowId:'secret-window',day,clock:'12:00',zone,atMs:alarm},alarm);
describe('verified private Android pending request review',()=>{
 it('returns only exact own task/start/check-in, study and meal/water times sorted; no identifiers or names',()=>{
  const foreign=task('B','foreign'),med=request('lq-med:med-secret',{kind:'medication-reminder',reminderId:'med-secret'});
  const ownedMed={...request('lq-med:med-secret:2026-12-23:1200',{kind:'medication-reminder',owner:'A',reminderId:'med-secret',scheduledDate:day,scheduledTime:'12:00',lifeQuestAtMs:at}),trigger:{type:'date',repeats:false,value:at,channelId:'medication-reminders'}};
  const entries=[task('A','one',at,2,at+1800000),study(),foreign,care(),task(),med,ownedMed,request('other',{kind:'unknown'})];
  const before=JSON.stringify(entries),r=inspectAndroidPhoneQueue(entries,'A',now);
  expect(r).toEqual({checkedAtMs:+now,unverified:false,items:[
    {category:'care',kind:'care',atMs:at},{category:'study',kind:'study',atMs:at},
    {category:'task',kind:'task-start',atMs:at},{category:'task',kind:'task-check-in',atMs:at+1800000}
  ]});
  expect(JSON.stringify(r)).not.toMatch(/SECRET|secret|foreign|medication|one/);
  expect(JSON.stringify(entries)).toBe(before);
 });
 it('verifies real native date trigger rather than trusting intended payload',()=>{
  const correct=task();
  for(const trigger of [undefined,{...correct.trigger,value:at+1000},{...correct.trigger,repeats:true},{...correct.trigger,channelId:'medication-reminders'},{...correct.trigger,type:'calendar'},{...correct.trigger,value:String(at)},{type:'date',value:at}])
    expect(inspectAndroidPhoneQueue([{...correct,trigger}],'A',now)).toEqual({checkedAtMs:+now,items:[],unverified:true});
  expect(inspectAndroidPhoneQueue([task('A','late',Date.parse('2026-12-23T10:59Z'))],'A',now)?.items).toEqual([]);
 });
 it('rejects unowned/legacy, wrong IDs and duplicate requests without returning other account details',()=>{
  const exact=task();
  const bad=[{...exact,identifier:'task_occurrence:wrong_beat1'},request('task_legacy_beat1',{kind:'task-reminder'}),care('A',at+60000),{...study(),identifier:'lq-study:[]'}];
  expect(inspectAndroidPhoneQueue(bad,'A',now)).toMatchObject({items:[],unverified:true});
  expect(inspectAndroidPhoneQueue([exact,exact,study()],'A',now)).toMatchObject({items:[{category:'study',kind:'study',atMs:at}],unverified:true});
  expect(inspectAndroidPhoneQueue([task('B','foreign'),care('B'),study('B')],'A',now)).toEqual({checkedAtMs:+now,items:[],unverified:false});
 });
 it('accepts native serialized payload but rejects conflicting exact fields',()=>{
  const a=task(),b=task('A','one',at+60000);
  const serialized={...a,content:{title:'SECRET',dataString:JSON.stringify(a.content.data)}};
  expect(inspectAndroidPhoneQueue([serialized],'A',now)?.items).toHaveLength(1);
  expect(inspectAndroidPhoneQueue([{...a,content:{...a.content,dataString:JSON.stringify(b.content.data)}}],'A',now)).toMatchObject({items:[],unverified:true});
  expect(inspectAndroidPhoneQueue(null,'A',now)).toBeNull();
  expect(inspectAndroidPhoneQueue([], '',now)).toBeNull();
  expect(inspectAndroidPhoneQueue([], 'A',new Date('bad'))).toBeNull();
  expect(inspectAndroidPhoneQueue(Array(2001).fill(null),'A',now)).toBeNull();
 });
 it('compares current saved choices only to verified pending requests, not actual delivery',()=>{
  const rows=inspectAndroidPhoneQueue([task(),study(),care()],'A',now)!;
  const selections:DeviceAlertPreferences={task:false,study:true,care:true,prayer:false};
  expect(pausedQueuedPhoneAlerts(rows,true,selections)).toBe(1);
  expect(pausedQueuedPhoneAlerts(rows,false,selections)).toBe(3);
  expect(pausedQueuedPhoneAlerts(rows,true,null)).toBe(0);
 });
});
