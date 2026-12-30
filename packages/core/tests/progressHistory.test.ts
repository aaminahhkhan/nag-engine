import {describe,expect,it} from 'vitest';
import {parseProgressHistory,progressPeriodIntent,historyChoiceCurrent,historyChoiceRead,gentleReturnIntent,returnChoiceRead,HISTORY_CHOICE_MS,type HistoryChoice,progressHistoryDays,progressRangeDays,progressSourceWindow,summarizeProgress,localProgressHistory,type ProjectCard,type DailyReviewEntry} from '../src';
const today='2027-01-02',zone='Asia/Karachi',owner='A';
const days=progressHistoryDays(today,7);
const payload={owner_id:owner,profile_day:today,profile_timezone:zone,window_days:7,days:days.map((day,i)=>({day,closed:i<6,done:i===1?2:0,pending:i===1?1:0,skipped:i===2?1:0,task_xp:i===1?20:0,task_coins:i===1?4:0}))};
describe('read-only progress history',()=>{
 it('recognizes only explicit supported calendar periods, recognizes the current week but never guesses other periods or mutation requests',()=>{
  for(const [message,window] of [['What did I accomplish in the last 14 days?',14],['Show me my progress for the past seven days',7],['Open progress journal for the last thirty days.',30],['What did I do over the past 30 days?',30]] as const)expect(progressPeriodIntent(message)).toEqual({kind:'journal',window});
  for(const message of ['What did I finish this week?','Show my progress this calendar week.','How much progress have I made this week?'])expect(progressPeriodIntent(message)).toEqual({kind:'journal',window:'week'});
  for(const message of ['What did I do last week?','What did I do over the previous 30 days?','Show my progress in the past 8 days','Show progress for the last month','Review my progress in the last 14 days excluding today'])expect(progressPeriodIntent(message)).toEqual({kind:'clarify'});
  for(const message of ['Mark tasks done in the last 7 days','What did I do yesterday?','What did I do last Monday?','Show my progress journal','Show my Coin history for the last 7 days','What did I do 14 days ago?'])expect(progressPeriodIntent(message)).toBeNull();
 });
 it('only uses short history replies while an exact owner and calendar clarification is live',()=>{
  const period:HistoryChoice={kind:'period',owner,day:today,zone,openedAt:1000};
  expect(progressPeriodIntent('Show my progress')).toEqual({kind:'clarify'});
  expect(historyChoiceRead(period,'This week please')).toBe('Show my progress this week');
  expect(historyChoiceRead(period,'fourteen days please')).toBe('Show my progress for the last fourteen days');
  expect(historyChoiceRead(period,'the past 30 days')).toBe('Show my progress for the last 30 days');
  for(const m of ['yes','14','14 minutes','14 days of rest','8 days','previous 14 days','add 14 days','yesterday'])expect(historyChoiceRead(period,m)).toBeNull();
  const day={...period,kind:'day' as const};
  for(const message of ['yesterday','12 days ago','31 Dec 2026']){
   const read=historyChoiceRead(day,message);expect(read).toBe('What did I do '+message.toLowerCase());
  }
  for(const m of ['yes','12 days','this Thursday','cancel','next task','32 Jan 2027'])expect(historyChoiceRead(day,m)).toBeNull();
  expect(historyChoiceCurrent(period,owner,today,zone,1000+HISTORY_CHOICE_MS-1)).toBe(true);
  expect(historyChoiceCurrent(period,owner,today,zone,1000+HISTORY_CHOICE_MS)).toBe(false);
  expect(historyChoiceCurrent(period,owner,today,zone,999)).toBe(false);
  expect(historyChoiceCurrent(period,'B',today,zone,1001)).toBe(false);
  expect(historyChoiceCurrent(period,owner,'2027-01-03',zone,1001)).toBe(false);
  expect(historyChoiceCurrent(period,owner,today,'UTC',1001)).toBe(false);
 });
 it('recognizes only reported returns and exact next-step choices without guessing absence',()=>{
  for(const m of ['I missed three days','I was away for 3 days','I haven’t studied for several days.','I’m back after 7 days, help me catch up','Help me start again'])expect(gentleReturnIntent(m)).toBe(true);
  for(const m of ['I will miss three days','I missed 2 days','Add task: I missed three days','I have three days','I missed three days of medication','I missed three days, mark everything done'])expect(gentleReturnIntent(m)).toBe(false);
  const choice:HistoryChoice={kind:'return',owner,day:today,zone,openedAt:1000};
  expect(historyChoiceRead(choice,'yesterday')).toBeNull();
  expect(returnChoiceRead('Review today')).toBe('today');
  expect(returnChoiceRead('Review one missed study session')).toBe('study');
  expect(returnChoiceRead('Review the last 3 days')).toBe('recent');
  for(const m of ['yes','3 days','move everything','review study'])expect(returnChoiceRead(m)).toBeNull();
  expect(historyChoiceCurrent(choice,owner,today,zone,1000+HISTORY_CHOICE_MS)).toBe(false);
  expect(historyChoiceCurrent(choice,'B',today,zone,1001)).toBe(false);
 });
 it('verifies exact account, calendar and ordered day range across years',()=>{
  expect(days).toEqual(['2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02']);
  const snap=parseProgressHistory(payload,owner,today,zone,7)!;expect(snap.days).toHaveLength(7);
  expect(summarizeProgress(snap.days)).toEqual({done:2,pending:1,skipped:1,taskXP:20,taskCoins:4,daysWithEntries:2});
  for(const invalid of [{...payload,owner_id:'B'},{...payload,profile_timezone:'UTC'},{...payload,profile_day:'2027-01-03'},{...payload,window_days:14},{...payload,days:[...payload.days].reverse()},{...payload,days:payload.days.slice(1)}])
   expect(parseProgressHistory(invalid,owner,today,zone,7)).toBeNull();
  expect(parseProgressHistory({...payload,days:payload.days.map((d,i)=>i===0?{...d,task_xp:1}:d)},owner,today,zone,7)).toBeNull();
  expect(parseProgressHistory({...payload,days:payload.days.map((d,i)=>i===0?{...d,pending:-1}:d)},owner,today,zone,7)).toBeNull();
 });
 it('filters the complete verified seven dates to Monday through the profile day, crossing year boundaries',()=>{
  expect(progressSourceWindow('week')).toBe(7);
  expect(progressRangeDays('2026-12-21','week')).toEqual(['2026-12-21']);
  expect(progressRangeDays('2026-12-23','week')).toEqual(['2026-12-21','2026-12-22','2026-12-23']);
  expect(progressRangeDays('2027-01-02','week')).toEqual(days.slice(1));
  expect(progressRangeDays('2027-01-03','week')).toEqual(progressHistoryDays('2027-01-03',7));
  expect(progressRangeDays('2027-02-30','week')).toEqual([]);
  const card:ProjectCard={id:'week-card',title:'Exam',kind:'exam',dueDate:'',nextStep:'',completed:true,studyPlan:{targetMinutes:60,sessions:[
   {id:'old',day:days[0],completedOn:days[0],minutes:30,topic:'Earlier Sunday',complete:true},
   {id:'now',day:days[1],completedOn:days[1],minutes:20,topic:'Monday',complete:true},
  ]},progress:[{id:'old-timer',date:days[0],note:'Earlier',focusLog:{minutes:10,finishedAtMs:0,finishedZone:zone}}]};
  const local=localProgressHistory([card],[],progressRangeDays(today,'week'));
  expect(local.reduce((n,r)=>n+r.studyMinutes,0)).toBe(20);
  expect(local.reduce((n,r)=>n+r.focusTimerMinutes,0)).toBe(0);
  const snap=parseProgressHistory(payload,owner,today,zone,7)!;
  const allowed=new Set(progressRangeDays(today,'week'));
  expect(summarizeProgress(snap.days.filter(row=>allowed.has(row.day)))).toEqual(summarizeProgress(snap.days.slice(1)));
 });
 it('uses actual completed study date; includes finished cards, avoids focus/study double counting and missing values',()=>{
  const card:ProjectCard={id:'a',title:'Exam',kind:'exam',dueDate:'',nextStep:'',completed:true,studyPlan:{targetMinutes:100,sessions:[
   {id:'s',day:days[0],completedOn:days[2],minutes:25,topic:'Study',complete:true},
   {id:'pending',day:days[2],minutes:60,topic:'Not done',complete:false},
  ]},progress:[{id:'f',date:days[2],note:'Focus',focusLog:{minutes:25,finishedAtMs:0,finishedZone:zone,studySessionId:'s',studyTopic:'Study'}}]};
  const review:DailyReviewEntry={day:days[2],stage:'morning',energy:'low',focusTitle:null,note:'Not exported',counts:{done:0,pending:0,skipped:0,studyDoneMinutes:0,studyPendingMinutes:0},updatedAt:'2026-12-29T10:00:00Z'};
  const result=localProgressHistory([card],[{...review,stage:'evening',energy:'steady'},review],days);
  expect(result[0]).toEqual({day:days[0],studyMinutes:0,focusTimerMinutes:0,reportedStudyMinutes:0});
  expect(result[2]).toEqual({day:days[2],studyMinutes:25,focusTimerMinutes:25,reportedStudyMinutes:0,energy:{value:'steady',stage:'evening'}});
 });
});
