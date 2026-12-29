import {describe,expect,it} from 'vitest';
import {captureProtectedTime} from '../src/planner/chatProtectedTime';
import {protectedTimeBlocks,validProtectedTime} from '../src/planner/protectedTime';
const parse=(text:string,day='2026-12-31')=>captureProtectedTime(text,day,'Asia/Karachi');
describe('explicit personal time chat review',()=>{
 it('recognizes a meal reminder preserving an explicit duration and date',()=>{
  expect(parse('Remind me to eat lunch tomorrow at 13:00 for 30 min')).toEqual({kind:'draft',draft:{kind:'meal',title:'Lunch',day:'2027-01-01',time:'13:00',minutes:'30',reminderEnabled:true,reviewedDay:'2026-12-31',zone:'Asia/Karachi'}});
 });
 it('normalizes explicit natural clocks and durations without inventing an alert',()=>{
  expect(parse('Please remind me to drink water tomorrow at 9 am')).toMatchObject({kind:'draft',draft:{kind:'hydration',time:'09:00',reminderEnabled:true}});
  expect(parse('Remind me to eat lunch on Friday at 1pm for half an hour')).toMatchObject({kind:'draft',draft:{day:'2027-01-01',time:'13:00',minutes:'30',reminderEnabled:true}});
  expect(parse('Block time for tuition every Monday and Friday at 3 p.m. for 1 hour 30 minutes')).toMatchObject({kind:'draft',draft:{days:[1,5],time:'15:00',minutes:'90',reminderEnabled:false}});
  expect(parse('Block time for rest tomorrow at noon for an hour')).toMatchObject({kind:'draft',draft:{day:'2027-01-01',time:'12:00',minutes:'60',reminderEnabled:false}});
  expect(parse('Block time for sleep tomorrow at midnight for 8 hours')).toMatchObject({kind:'draft',draft:{time:'00:00',minutes:'480',reminderEnabled:false}});
 });
 it('leaves unspecified time/duration blank and never enables an unrequested alert',()=>{
  expect(parse('Block time for water')).toMatchObject({kind:'draft',draft:{kind:'hydration',day:'2026-12-31',time:'',minutes:'',reminderEnabled:false}});
  expect(parse('Protect time for rest today for 20 minutes at 17:30')).toMatchObject({kind:'draft',draft:{kind:'rest',time:'17:30',minutes:'20',reminderEnabled:false}});
 });
 it('drafts explicit recurring university and tuition hours without inventing reward-bearing tasks or phone alerts',()=>{
  const first=parse('Protect time for university weekdays at 09:00 for 360 min','2026-12-23');
  const second=parse('Block time for tuition weekdays at 15:00 for 240 min','2026-12-23');
  expect(first).toMatchObject({kind:'draft',draft:{kind:'class',title:'University',days:[1,2,3,4,5],time:'09:00',minutes:'360',reminderEnabled:false}});
  expect(second).toMatchObject({kind:'draft',draft:{kind:'work',title:'Tuition',days:[1,2,3,4,5],time:'15:00',minutes:'240',reminderEnabled:false}});
  if(first?.kind!=='draft'||second?.kind!=='draft')throw Error('Draft required');
  const entries=[first,second].map((r,i)=>({id:String(i),kind:r.draft.kind,title:r.draft.title,day:r.draft.day,time:r.draft.time,minutes:Number(r.draft.minutes),days:r.draft.days}));
  expect(entries.every(validProtectedTime)).toBe(true);
  const blocks=protectedTimeBlocks(entries,new Date('2026-12-23T08:00:00+05:00'),'Asia/Karachi');
  expect(blocks.filter(b=>b.starts_at.startsWith('2026-12-23')).map(b=>[b.title,b.starts_at,b.ends_at])).toEqual([
   ['University','2026-12-23T04:00:00.000Z','2026-12-23T10:00:00.000Z'],['Tuition','2026-12-23T10:00:00.000Z','2026-12-23T14:00:00.000Z']]);
  expect(blocks.some(b=>b.starts_at.startsWith('2026-12-26'))).toBe(false);
  expect(parse('Block time for commute weekends')).toMatchObject({kind:'draft',draft:{kind:'travel',days:[6,7],minutes:'',time:''}});
 });
 it('refuses ambiguous, invalid and past dates, unsupported repeats or alerts, and duplicate values',()=>{
  for(const message of ['Remind me to eat lunch at 1','Remind me to eat lunch at 13pm','Block time for lunch on Thursday','Block time for lunch next Friday','Block time for lunch on Friday and Monday','Block time for lunch every Monday and Monday','Block time for rest for about an hour','Block time for lunch weekly','Block time for water at 25:00','Block time for sleep for 0 mins','Block time for rest on 2026-12-30','Block time for appointment on 2027-02-30','Remind me to sleep at 23:00','Block time for lunch weekdays weekends','Block time for lunch today tomorrow','Block time for water at 12:00 at 13:00'])expect(parse(message),message).toEqual({kind:'clarify'});
  expect(parse('I ate lunch')).toBeNull();expect(parse('Add: lunch meeting slides')).toBeNull();expect(parse('Remind me to submit homework')).toBeNull();
 });
});

import {parseChatProtectedEdit,matchingProtectedEditWindows,protectedEditSelection,type ChatProtectedEditSeed} from '../src/planner/chatProtectedTime';
import type {ProtectedTime} from '../src/planner/protectedTime';
describe('explicit protected-window edit review',()=>{
 const row:ProtectedTime={id:'tuition-a',title:'Tuition',kind:'work',day:'2026-12-20',time:'15:00',minutes:180,days:[1,2,3]};
 const lunch:ProtectedTime={id:'lunch-a',title:'Lunch',kind:'meal',day:'2026-12-24',time:'13:00',minutes:30,reminderEnabled:true};
 it('only accepts clear proposals; duration and repeat are independent of the source',()=>{
  expect(parseChatProtectedEdit('Edit protected time: Tuition')).toEqual({kind:'review',request:{title:'Tuition',proposal:{}}});
  expect(parseChatProtectedEdit('Change protected time: Tuition to 4 pm')).toEqual({kind:'review',request:{title:'Tuition',proposal:{time:'16:00'}}});
  expect(parseChatProtectedEdit('Change protected window: Lunch to 45 min')).toEqual({kind:'review',request:{title:'Lunch',proposal:{minutes:45}}});
  expect(parseChatProtectedEdit('Move my protected time: “Tuition” to every Monday and Friday at 7 pm.')).toEqual({kind:'review',request:{title:'Tuition',proposal:{days:[1,5],time:'19:00'}}});
  for(const value of ['Edit protected time','Change protected time: Tuition to 4','Change protected time: Tuition to tomorrow','Change protected time: Tuition to untimed','Change protected time: Tuition to 0 min','Edit protected time: Tuition; add task'])expect(parseChatProtectedEdit(value),value).toEqual({kind:'clarify'});
  expect(parseChatProtectedEdit('Protect time for lunch tomorrow')).toBeNull();
 });
 it('preserves exact source and refuses foreign identity, stale source, wrong date or zone',()=>{
  const second={...row,id:'tuition-b',time:'16:00'};
  const rows=[row,second,lunch];expect(matchingProtectedEditWindows(rows,'TUITION')).toEqual([row,second]);expect(matchingProtectedEditWindows(rows,'Tuit')).toEqual([]);
  expect(matchingProtectedEditWindows([row,row],'Tuition')).toBeNull();
  const seed:ChatProtectedEditSeed={owner:'A',reviewedDay:'2026-12-24',zone:'Asia/Karachi',request:{title:'Lunch',proposal:{time:'14:00'}},rows};
  expect(protectedEditSelection(seed,lunch,'A',seed.reviewedDay,seed.zone)).toEqual(lunch);
  expect(protectedEditSelection(seed,{...lunch,minutes:31},'A',seed.reviewedDay,seed.zone)).toBeNull();
  expect(protectedEditSelection(seed,row,'A',seed.reviewedDay,seed.zone)).toBeNull();
  expect(protectedEditSelection(seed,lunch,'B',seed.reviewedDay,seed.zone)).toBeNull();
  expect(protectedEditSelection(seed,lunch,'A','2026-12-25',seed.zone)).toBeNull();
  expect(protectedEditSelection(seed,lunch,'A',seed.reviewedDay,'UTC')).toBeNull();
 });
});

import {reviewProtectedBatch} from '../src/planner/reviewedProtectedBatch';
describe('natural fixed commitments and combined review',()=>{
 it('reads exact ranges, weekdays, dates, and no automatic alerts',()=>{
  expect(parse('I have university from 9 am to 3 pm weekdays')).toMatchObject({kind:'draft',draft:{kind:'class',time:'09:00',minutes:'360',days:[1,2,3,4,5],reminderEnabled:false}});
  expect(parse('I have an appointment tomorrow from 10 am to noon')).toMatchObject({kind:'draft',draft:{kind:'appointment',day:'2027-01-01',time:'10:00',minutes:'120'}});
  expect(parse('Protect time for rest tomorrow from 13:00 to 14:05')).toMatchObject({kind:'draft',draft:{time:'13:00',minutes:'65'}});
  for(const message of ['I have university from 9 to 3 weekdays','I have university from 9 am to 3 pm','I have classes today from 3 pm to 9 am','I have class tomorrow from noon to noon','I have a class tomorrow from 9 am to 3 pm for 20 min','I have class tomorrow at 9 am']) expect(parse(message),message).toEqual({kind:'clarify'});
  expect(parse('I have classes to teach')).toBeNull();
  expect(captureProtectedTime('I have class today from 1 am to 4 am','2026-03-08','America/New_York')).toEqual({kind:'clarify'});
  expect(captureProtectedTime('I have class today from midnight to 1 am','2026-11-01','America/New_York')).toEqual({kind:'clarify'});
 });
 it('batch keeps every explicit date, never silently drops a segment',()=>{
  const msg='I have university from 9 am to 3 pm weekdays; tuition from 3 pm to 7 pm weekdays; lunch tomorrow from noon to 12:30 pm';
  const parsed=parse(msg);if(parsed?.kind!=='batch')throw Error('Expected batch');
  expect(parsed.drafts.map(d=>[d.kind,d.title,d.day,d.time,d.minutes,d.days])).toEqual([
   ['class','University','2026-12-31','09:00','360',[1,2,3,4,5]],['work','Tuition','2026-12-31','15:00','240',[1,2,3,4,5]],['meal','Lunch','2027-01-01','12:00','30',undefined]]);
  for(const message of [msg+'; ambiguous task',msg+'; remind me to eat dinner at 7pm for 30 min',msg+'; work tomorrow; rest tomorrow; commute tomorrow; school tomorrow',msg+';'])expect(parse(message),message).toEqual({kind:'clarify'});
  expect(parse('I have exam Networks tomorrow; add task: Notes')).toBeNull();
  expect(parse('I have classes weekdays from 09:00 to 15:00, and tuition weekdays from 15:00 to 19:00')).toMatchObject({kind:'batch'});
 });
 it('reviews only selected rows, protects duplicates, refuses stale calendar, and keeps original unchanged',()=>{
  const parsed=parse('I have university weekdays from 9 am to 3 pm; tuition weekdays from 3 pm to 7 pm');
  if(parsed?.kind!=='batch')throw Error('Expected batch');
  const items=parsed.drafts.map((draft,i)=>({id:'qa-'+i,draft,selected:true}));
  const result=reviewProtectedBatch(items,[],'2026-12-31','Asia/Karachi');
  if(!('entries'in result))throw Error(result.error);
  expect(result.entries).toHaveLength(2);expect(result.entries.every(r=>!r.reminderEnabled)).toBe(true);
  expect(reviewProtectedBatch(items,result.entries,'2026-12-31','Asia/Karachi')).toMatchObject({error:expect.stringContaining('already reserves')});
  expect(reviewProtectedBatch(items,[],'2027-01-01','Asia/Karachi')).toHaveProperty('error');
  expect(reviewProtectedBatch(items,[],'2026-12-31','UTC')).toHaveProperty('error');
  const one=reviewProtectedBatch(items.map((row,i)=>({...row,selected:i===1})),[result.entries[0]],'2026-12-31','Asia/Karachi');
  expect(one).toEqual({entries:[result.entries[1]]});
  expect(reviewProtectedBatch(items.map(row=>({...row,selected:false})),[],'2026-12-31','Asia/Karachi')).toHaveProperty('error');
  expect(reviewProtectedBatch([{...items[0],draft:{...items[0].draft,reminderEnabled:true}}],[],'2026-12-31','Asia/Karachi')).toHaveProperty('error');
 });
});

it('keeps a native rollover batch on the explicitly selected date',()=>{
 const text='I have class on 2026-12-24 from 9 am to 10 am; work on 2026-12-24 from 4 pm to 5 pm';
 for(const today of ['2026-12-23','2026-12-24']){
  const batch=captureProtectedTime(text,today,'UTC');
  expect(batch).toMatchObject({kind:'batch',drafts:[{day:'2026-12-24',time:'09:00',minutes:'60'},{day:'2026-12-24',time:'16:00',minutes:'60'}]});
 }
});
