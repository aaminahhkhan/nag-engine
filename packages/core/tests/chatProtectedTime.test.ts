import {describe,expect,it} from 'vitest';
import {captureProtectedTime} from '../src/planner/chatProtectedTime';
import {protectedTimeBlocks,validProtectedTime} from '../src/planner/protectedTime';
const parse=(text:string,day='2026-12-31')=>captureProtectedTime(text,day,'Asia/Karachi');
describe('explicit personal time chat review',()=>{
 it('recognizes a meal reminder preserving an explicit duration and date',()=>{
  expect(parse('Remind me to eat lunch tomorrow at 13:00 for 30 min')).toEqual({kind:'draft',draft:{kind:'meal',title:'Lunch',day:'2027-01-01',time:'13:00',minutes:'30',reminderEnabled:true,reviewedDay:'2026-12-31',zone:'Asia/Karachi'}});
 });
 it('normalizes explicit natural clocks and durations without inventing an alert',()=>{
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
