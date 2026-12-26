import {describe,it,expect} from 'vitest';
import {capturePrayerBreak,preparePrayerBreak,prayerProgressLabel,protectedTimeBlocks,protectedOccurrence,decodeProtectedTimes,validProtectedTime,applyReviewedProtectedTime,agendaTimeline,chooseFreeTimeTask,PRAYER_ORDER,type PrayerOccurrenceItem,type ProtectedTime,type HomeTaskItem} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=new Date(day+'T10:00:00Z'),owner='a';
const prayer=(name:PrayerOccurrenceItem['prayer'],start:string,end:string,more:Partial<PrayerOccurrenceItem>={}):PrayerOccurrenceItem=>({id:name,prayer:name,occurrence_date:day,window_start:start,window_end:end,status:'pending',marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0,...more});
const asr=prayer('asr',day+'T10:30Z',day+'T12:00Z');
const draft=capturePrayerBreak(asr,owner,day,zone,now)!;
const input={id:'prayer-break-1',day,time:'16:00',minutes:15};
const context={owner,today:day,zone,now,row:asr,entries:[],blocks:[],tasks:[]};
describe('truthful prayer progress',()=>{
 it('never counts disabled, missing, partial, duplicate or previous-day carryover as today’s five',()=>{
  const daily=PRAYER_ORDER.map((p,i)=>prayer(p,day+'T0'+i+':00Z',day+'T0'+(i+1)+':00Z',{status:i===1?'done':'pending'}));
  expect(prayerProgressLabel(daily,day,zone,false,true)).toBe('Prayer tracking off');
  expect(prayerProgressLabel([],day,zone,true,false)).toBe('Prayer location needed');
  expect(prayerProgressLabel(daily,day,zone,true,true,true)).toBe('Checking prayer times');
  expect(prayerProgressLabel(daily.slice(0,4),day,zone,true,true)).toBe('Prayer times not verified');
  expect(prayerProgressLabel([...daily.slice(0,4),daily[0]],day,zone,true,true)).toBe('Prayer times not verified');
  expect(prayerProgressLabel([...daily,{...daily[4],occurrence_date:'2026-12-22',id:'old-isha'}],day,zone,true,true)).toBe('1/5 prayers');
 });
});
describe('reviewed prayer break',()=>{
 it('requires exact future date/time/duration within the actual verified window',()=>{
  const p=preparePrayerBreak(draft,input,context);if('error'in p)throw Error(p.error);
  expect(p).toMatchObject({start:day+'T11:00:00.000Z',end:day+'T11:15:00.000Z',entry:{kind:'prayer',title:'Asr prayer break',minutes:15}});
  expect(validProtectedTime(p.entry)).toBe(true);expect(p.entry.reminderEnabled).toBeUndefined();expect(p.entry.days).toBeUndefined();
  expect(preparePrayerBreak(draft,{...input,time:'15:20'},context)).toHaveProperty('error');
  expect(preparePrayerBreak(draft,{...input,time:'16:55',minutes:10},context)).toHaveProperty('error');
  expect(preparePrayerBreak(draft,{...input,time:'',minutes:0},context)).toHaveProperty('error');
  expect(preparePrayerBreak(draft,input,{...context,owner:'b'})).toHaveProperty('error');
  expect(preparePrayerBreak(draft,input,{...context,row:{...asr,status:'done'}})).toHaveProperty('error');
  expect(preparePrayerBreak(draft,input,{...context,row:{...asr,window_end:day+'T12:01Z'}})).toHaveProperty('error');
  expect(preparePrayerBreak(draft,input,{...context,now:new Date(day+'T11:00Z')})).toHaveProperty('error');
 });
 it('works around real pending commitments and prevents duplicate reservations',()=>{
  const p=preparePrayerBreak(draft,input,context);if('error'in p)throw Error(p.error);
  expect(preparePrayerBreak(draft,input,{...context,entries:[p.entry]})).toHaveProperty('error');
  const busy={id:'fixed',title:'Class',starts_at:day+'T11:10Z',ends_at:day+'T11:30Z'};
  expect(preparePrayerBreak(draft,input,{...context,blocks:[busy]})).toHaveProperty('error');
  expect(preparePrayerBreak(draft,input,{...context,tasks:[{id:'t',day,clock:'16:10',at:day+'T11:10Z',minutes:25}]})).toHaveProperty('error');
  expect(preparePrayerBreak(draft,input,{...context,tasks:[{id:'t',day,clock:'15:50',at:null,minutes:null}]})).toHaveProperty('error');
  expect(applyReviewedProtectedTime([p.entry],null,{...p.entry,id:'other'})).toBeNull();
  expect(()=>decodeProtectedTimes(JSON.stringify({version:1,entries:[p.entry,{...p.entry,id:'other'}]}))).toThrow();
 });
 it('pins the original instant and protects it in the existing planner without pretending it marks prayer',()=>{
  const p=preparePrayerBreak(draft,input,context);if('error'in p)throw Error(p.error);
  expect(protectedOccurrence(p.entry,'UTC')?.startsAt).toBe(p.start);
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:[p.entry]}))).toEqual([p.entry]);
  expect(validProtectedTime({...p.entry,days:[1]})).toBe(false);
  expect(validProtectedTime({...p.entry,reminderEnabled:true})).toBe(false);
  const projection=protectedTimeBlocks([p.entry],now,'UTC');
  expect(projection[0]).toMatchObject({domain:'prayer',starts_at:p.start,ends_at:p.end});
  const row=agendaTimeline([],[],[],day,'UTC',[p.entry]).find(x=>x.source==='personal');
  expect(row).toMatchObject({time:'11:00',duration:15,status:'pending',title:'Asr prayer break'});
  const task:HomeTaskItem={id:'task',task_id:'task',title:'Work',duration_min:55,scheduled_at:null,status:'pending',important:false,effort:2,kind:'one_off',occurrence_date:day,xp_awarded:0,coins_awarded:0};
  expect(chooseFreeTimeTask([task],new Date(day+'T10:30Z'),new Date(day+'T11:45Z'),{timeZone:'UTC',commitments:projection})).toMatchObject({kind:'next_commitment'});
 });
 it('handles previous-day Isha continuing after midnight and refuses expired or ambiguous clocks',()=>{
  const old=prayer('isha','2026-12-22T16:00Z',day+'T00:00Z',{occurrence_date:'2026-12-22'});
  const instant=new Date('2026-12-22T19:30Z'),carryDraft=capturePrayerBreak(old,owner,day,zone,instant)!;
  const result=preparePrayerBreak(carryDraft,{id:'carry',day,time:'00:45',minutes:10},{...context,row:old,now:instant});
  expect(result).toHaveProperty('entry');
  expect(capturePrayerBreak(old,owner,day,zone,now)).toBeNull();
  const ambiguous=prayer('isha','2026-11-01T01:00Z','2026-11-01T10:00Z',{occurrence_date:'2026-10-31'});
  const localNow=new Date('2026-11-01T06:00Z'),src=capturePrayerBreak(ambiguous,owner,'2026-10-31','America/Los_Angeles',localNow)!;
  expect(preparePrayerBreak(src,{id:'bad',day:'2026-11-01',time:'01:30',minutes:10},
   {owner,today:'2026-10-31',zone:'America/Los_Angeles',now:localNow,row:ambiguous,entries:[],blocks:[]})).toHaveProperty('error');
 });
});
