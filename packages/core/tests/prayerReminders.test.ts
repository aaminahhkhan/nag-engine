import {describe,it,expect} from 'vitest';
import {computePrayerReminderPlan,parsePrayerReminderTarget,prayerReminderIdentifier,inspectAndroidPhoneQueue,pausedQueuedPhoneAlerts,PRAYER_ORDER,type PrayerOccurrenceItem} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=new Date(day+'T06:00Z');
const rows:PrayerOccurrenceItem[]=PRAYER_ORDER.map((p,i)=>{
 const starts=['00:00','07:00','10:00','13:00','14:00'],ends=['01:30','10:00','13:00','14:00','00:00'];
 return {id:'row-'+i,prayer:p,occurrence_date:day,window_start:day+'T'+starts[i]+':00Z',window_end:(i===4?'2026-12-24':day)+'T'+ends[i]+':00Z',status:'pending',marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0};
});
const settings={enabled:true,verified:true,day,zone};
const plan=(r=rows,s=settings)=>computePrayerReminderPlan(r,'owner-a',now,s);
describe('verified prayer phone starts',()=>{
 it('plans only future pending exact canonical starts, never prior Isha or tomorrow',()=>{
  const earlier={...rows[4],occurrence_date:'2026-12-22',id:'old'};
  const future={...rows[0],occurrence_date:'2026-12-24',id:'future'};
  const out=plan([earlier,...rows,future]);
  expect(out.state).toBe('ready');expect(out.items.map(x=>[x.target.prayer,x.at.toISOString()])).toEqual([
   ['dhuhr',day+'T07:00:00.000Z'],['asr',day+'T10:00:00.000Z'],['maghrib',day+'T13:00:00.000Z'],['isha',day+'T14:00:00.000Z']]);
  const marked=rows.map((r,i)=>i===1?{...r,status:'done' as const}:i===3?{...r,status:'skipped' as const}:r);
  expect(plan(marked).items.map(x=>x.target.prayer)).toEqual(['asr','isha']);
 });
 it('uses profile quiet hours including midnight wrap; off/invalid settings never arm',()=>{
  expect(plan(rows,{...settings,quietStart:'17:00',quietEnd:'07:00'} as typeof settings).items.map(x=>x.target.prayer)).toEqual(['dhuhr','asr']);
  expect(plan(rows,{...settings,quietStart:'17:00',quietEnd:'07:00'} as typeof settings).quietCount).toBe(2);
  expect(plan(rows,{...settings,enabled:false}).state).toBe('off');
  for(const s of [{...settings,verified:false},{...settings,day:'2026-12-24'},{...settings,zone:'invalid'},{...settings,quietStart:'99:00',quietEnd:'07:00'},{...settings,quietStart:'21:00'}]){
   expect(plan(rows,s)).toMatchObject({state:'unverified',items:[]});
  }
 });
 it('fails closed on incomplete, duplicate, overlapping, wrong-day, broken or unordered rows',()=>{
  for(const bad of [rows.slice(1),[...rows,rows[0]],rows.map((r,i)=>i===2?{...r,id:rows[1].id}:r),rows.map((r,i)=>i===2?{...r,window_start:day+'T09:00:00Z'}:r),rows.map((r,i)=>i===2?{...r,window_start:'bad'}:r),rows.map((r,i)=>i===2?{...r,window_start:'2026-12-24T00:00:00Z'}:r)]){
   expect(plan(bad)).toMatchObject({state:'unverified',items:[]});
  }
 });
 it('verifies exact prayer request identity, native time, privacy and saved paused category',()=>{
  const i=plan().items[0],data={kind:'prayer-reminder',...i.target};
  expect(parsePrayerReminderTarget(data)).toEqual(i.target);expect(prayerReminderIdentifier(i.target)).toBe(i.id);
  const request={identifier:i.id,content:{data,title:'private title'},trigger:{type:'date',repeats:false,channelId:'task-reminders',value:+i.at}};
  const info=inspectAndroidPhoneQueue([request],'owner-a',now)!;
  expect(info.items).toEqual([{category:'prayer',kind:'prayer',atMs:+i.at}]);expect(JSON.stringify(info)).not.toMatch(/owner|private|dhuhr|row-/);
  expect(pausedQueuedPhoneAlerts(info,true,{task:true,study:true,care:true,prayer:false})).toBe(1);
  expect(inspectAndroidPhoneQueue([request],'owner-b',now)).toMatchObject({items:[],unverified:false});
  expect(inspectAndroidPhoneQueue([{...request,trigger:{...request.trigger,value:+i.at+1000}}],'owner-a',now)).toMatchObject({items:[],unverified:true});
 });
});
