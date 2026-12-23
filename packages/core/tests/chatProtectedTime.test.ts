import {describe,expect,it} from 'vitest';
import {captureProtectedTime} from '../src/planner/chatProtectedTime';
const parse=(text:string,day='2026-12-31')=>captureProtectedTime(text,day,'Asia/Karachi');
describe('explicit personal time chat review',()=>{
 it('recognizes a meal reminder preserving an explicit duration and date',()=>{
  expect(parse('Remind me to eat lunch tomorrow at 13:00 for 30 min')).toEqual({kind:'draft',draft:{kind:'meal',title:'Lunch',day:'2027-01-01',time:'13:00',minutes:'30',reminderEnabled:true,reviewedDay:'2026-12-31',zone:'Asia/Karachi'}});
 });
 it('leaves unspecified time/duration blank and never enables an unrequested alert',()=>{
  expect(parse('Block time for water')).toMatchObject({kind:'draft',draft:{kind:'hydration',day:'2026-12-31',time:'',minutes:'',reminderEnabled:false}});
  expect(parse('Protect time for rest today for 20 minutes at 17:30')).toMatchObject({kind:'draft',draft:{kind:'rest',time:'17:30',minutes:'20',reminderEnabled:false}});
 });
 it('refuses ambiguous, invalid and past dates, repeat, unsupported alerts or duplicate values',()=>{
  for(const message of ['Remind me to eat lunch at 1pm','Block time for lunch every day','Block time for water at 25:00','Block time for sleep for 0 mins','Block time for rest on 2026-12-30','Block time for appointment on 2027-02-30','Remind me to sleep at 23:00','Block time for lunch today tomorrow','Block time for water at 12:00 at 13:00'])expect(parse(message),message).toEqual({kind:'clarify'});
  expect(parse('I ate lunch')).toBeNull();expect(parse('Add: lunch meeting slides')).toBeNull();expect(parse('Remind me to submit homework')).toBeNull();
 });
});
