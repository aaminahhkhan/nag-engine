import {describe,it,expect} from 'vitest';
import {parseChatDailyCare,isPrivateCareText,privateCareHistoryDraft,blankChatCareInput,sameChatCareScope,sameChatCareReadScope,validCareReadTarget,duplicateChatCareEntry,reviewedCareEntry,type CareEntry} from '../src';
const day='2026-12-23',zone='Asia/Karachi',owner='owner',now=new Date('2026-12-23T10:00:00+05:00');
const parse=(text:string)=>parseChatDailyCare(text,day,zone,now);
describe('private daily care review from Chat',()=>{
 it('recognizes exact amounts, days and clocks without guessing or changing other intents',()=>{
  expect(parse('Log water: 250 mL at 09:00 today')).toEqual({kind:'draft',input:{kind:'water',day,time:'09:00',ml:'250'}});
  expect(parse('Record my water: 300 ml yesterday at 9 am')).toEqual({kind:'draft',input:{kind:'water',day:'2026-12-22',time:'09:00',ml:'300'}});
  expect(parse('Log water: 250 mL now')).toEqual({kind:'draft',input:{kind:'water',day,time:'10:00',ml:'250'}});
  expect(parse('Log sleep: yesterday 23:00 to today 07:00')).toEqual({kind:'draft',input:{kind:'sleep',startDay:'2026-12-22',startTime:'23:00',wakeDay:day,wakeTime:'07:00'}});
  expect(parse('Record sleep: from on 2026-12-21 at 11 pm to on 2026-12-22 at 7 am')).toMatchObject({kind:'draft',input:{startDay:'2026-12-21',startTime:'23:00',wakeDay:'2026-12-22',wakeTime:'07:00'}});
  expect(parse('Open daily care')).toEqual({kind:'open'});
  for(const text of ['Log water: 2 cups at 09:00 today','Log water: 0 mL at 09:00 today','Log water: 10001 mL at 09:00 today','Log water: 250 mL at 9 today','Log water: 250 mL at 09:00 tomorrow','Log water: 250 mL at 09:00 on 2026-02-30','Log water: 250 mL at 09:00 today; do something','Log water'])expect(parse(text),text).toEqual({kind:'blank',recordKind:'water'});
  for(const text of ['Log sleep: 8h','Log sleep: yesterday 11 to today 7','Log sleep: yesterday 23:00 to tomorrow 07:00','Log sleep: yesterday 23:00 to today 07:00\nextra','Log sleep'])expect(parse(text),text).toEqual({kind:'blank',recordKind:'sleep'});
  for(const text of ['Remind me to drink water','Add task: drink water','I slept badly','Open private reminders','Show my projects'])expect(parse(text),text).toBeNull();
  expect(blankChatCareInput('water')).toEqual({kind:'water',day:'',time:'',ml:''});
  expect(blankChatCareInput('sleep')).toEqual({kind:'sleep',startDay:'',startTime:'',wakeDay:'',wakeTime:''});
 });
 it('opens the exact private day/category or seven-day history, with no measurement inference',()=>{
  expect(parse('Show my water log yesterday')).toEqual({kind:'read',target:{date:'2026-12-22',view:'day',category:'water'}});
  expect(parse('How much water did I log yesterday?')).toEqual({kind:'read',target:{date:'2026-12-22',view:'day',category:'water'}});
  expect(parse('Show my sleep log on December 19, 2026')).toEqual({kind:'read',target:{date:'2026-12-19',view:'day',category:'sleep'}});
  expect(parse('Show my water and sleep log on 2026-12-20')).toEqual({kind:'read',target:{date:'2026-12-20',view:'day',category:'all'}});
  expect(parse('Show my water and sleep history ending on 2026-12-20')).toEqual({kind:'read',target:{date:'2026-12-20',view:'history',category:'all'}});
  expect(parse('Show my water history')).toEqual({kind:'read',target:{date:day,view:'history',category:'all'}});
  expect(parse('Show my sleep log for the last 7 days')).toEqual({kind:'read',target:{date:day,view:'history',category:'all'}});
  expect(parse('Open daily care')).toEqual({kind:'open'});
  for(const text of ['Show my water log tomorrow','Show my sleep log on 2026-02-30','Show my water log on Monday','Show my water and sleep history ending next week','How much sleep did I log on Dec 20?', 'Show my water log yesterday; do something','How much water did I log tomorrow?']){expect(parse(text),text).toEqual({kind:'clarify_read'});expect(privateCareHistoryDraft(text)).toBe('');}
  expect(parseChatDailyCare('Show water log yesterday',day,zone,new Date('2026-12-24T00:01:00+05:00'))).toEqual({kind:'clarify_read'});
  const target={date:'2026-12-22',view:'day' as const,category:'water' as const},seed={owner,day,zone,target};
  expect(sameChatCareReadScope(seed,owner,day,zone,now)).toBe(true);
  expect(sameChatCareReadScope(seed,'else',day,zone,now)).toBe(false);
  expect(sameChatCareReadScope(seed,owner,day,'UTC',now)).toBe(false);
  expect(validCareReadTarget({...target,date:'2026-12-24'},day)).toBe(false);
  expect(validCareReadTarget({...target,view:'history'},day)).toBe(false);
 });
 it('excludes complete and malformed private commands from retained drafts',()=>{
  for(const text of ['Log water','Log water: 999 secret','Record my sleep: last night','Show water log','Open daily care']){expect(isPrivateCareText(text)).toBe(true);expect(privateCareHistoryDraft(text)).toBe('');}
  expect(privateCareHistoryDraft('Add a water reminder')).toBe('Add a water reminder');
 });
 it('binds a review to the profile day, zone and owner and never changes an actual measurement',()=>{
  const input=blankChatCareInput('water'),seed={owner,day,zone,input};
  expect(sameChatCareScope(seed,owner,day,zone,now)).toBe(true);
  expect(sameChatCareScope(seed,'other',day,zone,now)).toBe(false);
  expect(sameChatCareScope(seed,owner,day,'UTC',now)).toBe(false);
  expect(sameChatCareScope(seed,owner,day,zone,new Date('2026-12-24T00:01:00+05:00'))).toBe(false);
  const review=reviewedCareEntry({kind:'water',day,time:'09:00',ml:'250'},zone,'one',now,[]);
  if('error'in review)throw Error(review.error);
  const exact={...review.value,id:'old'} as CareEntry;
  expect(duplicateChatCareEntry(review.value,[exact])).toBe(true);
  expect(duplicateChatCareEntry(review.value,[{...exact,id:'old',kind:'water',day,time:'09:00',zone,at:'2026-12-23T04:00:00.000Z',ml:300}])).toBe(false);
  expect(reviewedCareEntry({kind:'water',day,time:'11:00',ml:'250'},zone,'future',now,[])).toHaveProperty('error');
 });
});

it('opens only explicitly requested meal log reviews and redacts their details',()=>{
 expect(parse('Log meal: Breakfast at 8:13 am today')).toEqual({kind:'draft',input:{kind:'meal',meal:'breakfast',day,time:'08:13'}});
 expect(parse('Record meal: Dinner yesterday at 7 pm')).toEqual({kind:'draft',input:{kind:'meal',meal:'dinner',day:'2026-12-22',time:'19:00'}});
 expect(parse('Log meal: Snack now')).toEqual({kind:'draft',input:{kind:'meal',meal:'snack',day,time:'10:00'}});
 expect(parse('Show my meal log yesterday')).toEqual({kind:'read',target:{date:'2026-12-22',view:'day',category:'meal'}});
 expect(parse('Show my meal history')).toEqual({kind:'read',target:{date:day,view:'history',category:'all'}});
 for(const input of ['Log meal: Lunch at 1 today','Log meal: lunch tomorrow at 1 pm','Log meal: unknown 8 am today','Log meal: private text; other text','Log meal']){expect(parse(input),input).toEqual({kind:'blank',recordKind:'meal'});expect(privateCareHistoryDraft(input)).toBe('');}
 for(const input of ['I ate lunch','Remind me to eat lunch','Add task: cook dinner'])expect(parse(input),input).toBeNull();
 expect(privateCareHistoryDraft('Show my meal log yesterday')).toBe('');
 expect(blankChatCareInput('meal')).toEqual({kind:'meal',meal:'',day:'',time:''});
});

it('requests explicit bounded periods and anchored dates privately, including meal counts',()=>{
 expect(parse('Show my daily care history for the last 30 days')).toEqual({kind:'read',target:{date:day,view:'history',category:'all',period:30}});
 expect(parse('How much water did I log in the past 14 days?')).toEqual({kind:'read',target:{date:day,view:'history',category:'all',period:14}});
 expect(parse('How much sleep did I log for the last fourteen days?')).toEqual({kind:'read',target:{date:day,view:'history',category:'all',period:14}});
 expect(parse('How many meals did I log yesterday?')).toEqual({kind:'read',target:{date:'2026-12-22',view:'day',category:'meal'}});
 expect(parse('How many meals did I record for the last 30 days?')).toEqual({kind:'read',target:{date:day,view:'history',category:'all',period:30}});
 expect(parse('Show my water log 14-day history ending on December 20, 2026')).toEqual({kind:'read',target:{date:'2026-12-20',view:'history',category:'all',period:14}});
 expect(parse('Show my meal history for the past thirty days ending yesterday')).toEqual({kind:'read',target:{date:'2026-12-22',view:'history',category:'all',period:30}});
 for(const message of ['Show my daily care history for the last 60 days','Show my water log 14-day history ending tomorrow','How many meals did I log for 14 days and tell my tutor','Show my water history for the last 30 days; create task']){
  expect(parse(message),message).toEqual({kind:'clarify_read'});expect(privateCareHistoryDraft(message)).toBe('');
 }
 expect(privateCareHistoryDraft('How many meals did I record for the last 30 days?')).toBe('');
 const seed={owner,day,zone,target:{date:day,view:'history' as const,category:'all' as const,period:30 as const}};
 expect(sameChatCareReadScope(seed,owner,day,zone,now)).toBe(true);
 expect(sameChatCareReadScope(seed,'else',day,zone,now)).toBe(false);
 expect(sameChatCareReadScope(seed,owner,day,zone,new Date('2026-12-24T00:01:00+05:00'))).toBe(false);
 expect(validCareReadTarget({...seed.target,period:60 as 30},day)).toBe(false);
 expect(validCareReadTarget({...seed.target,view:'day'},day)).toBe(false);
});

it('reviews natural first-person care reports and read requests without treating vague conversation as an event',()=>{
 expect(parse('I drank 283 mL of water at 9:17 am today.')).toEqual({kind:'draft',input:{kind:'water',day,time:'09:17',ml:'283'}});
 expect(parse('I had 175 ml water yesterday at 10am')).toMatchObject({kind:'draft',input:{kind:'water',day:'2026-12-22',time:'10:00',ml:'175'}});
 expect(parse('I slept from yesterday at 11:13 pm to today at 7:41 am.')).toEqual({kind:'draft',input:{kind:'sleep',startDay:'2026-12-22',startTime:'23:13',wakeDay:day,wakeTime:'07:41'}});
 expect(parse('I had lunch at 12:37 pm today.')).toEqual({kind:'draft',input:{kind:'meal',meal:'lunch',day,time:'12:37'}});
 expect(parse('I ate a snack now')).toEqual({kind:'draft',input:{kind:'meal',meal:'snack',day,time:'10:00'}});
 for(const [text,kind] of [['I drank 2 cups of water at 9 today.','water'],['I had 283 mL water','water'],['I drank 0 mL water now','water'],['I drank 283 mL water at 9 today; add a task','water'],['I slept from yesterday to today','sleep'],['I had breakfast tomorrow at 9 am','meal']]){
  expect(parse(text),text).toEqual({kind:'blank',recordKind:kind});expect(privateCareHistoryDraft(text)).toBe('');
 }
 for(const [text,category] of [['How much water did I drink today?','water'],['How long did I sleep today?','sleep'],['How much sleep did I get yesterday?','sleep'],['How many meals did I eat today?','meal']]){
  expect(parse(text),text).toEqual({kind:'read',target:{view:'day',date:text.includes('yesterday')?'2026-12-22':day,category}});expect(privateCareHistoryDraft(text)).toBe('');
 }
 expect(parse('How much water did I drink tomorrow?')).toEqual({kind:'clarify_read'});
 for(const text of ['I slept badly','I had lunch with my friend','I had lunch at school','I slept from exhaustion','I want to drink water','I did not drink 283 mL of water','I will eat lunch at 1 pm today','Remind me to drink water','How much water should I drink?']){
  expect(parse(text),text).toBeNull();expect(privateCareHistoryDraft(text)).toBe(text);
 }
 for(const text of ['I drank 283 mL of water at 9:17 am today.','I slept from yesterday at 11:13 pm to today at 7:41 am.','I had lunch at 12:37 pm today.'])expect(privateCareHistoryDraft(text)).toBe('');
});
