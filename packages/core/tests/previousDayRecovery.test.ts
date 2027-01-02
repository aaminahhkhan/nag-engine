import {describe,expect,it} from 'vitest';
import {parseCarryReceipt,parseHistoryCorrectionReceipt,historicalTaskFocusCurrent,sameHistoricalTaskFocus,type HistoricalTaskFocus,parseRecoverySnapshot,previousDayRecoveryIntent,pastHistoryIntent,historyDays,recoveryDays,recoveryStudy,recoveryTaskCounts,recentRecoveryDates,recentRecoveryIntent,recentRecoverySummary} from '../src/planner/previousDayRecovery';
import type {ProjectCard} from '../src/planner/projects';
const today='2026-12-23',day='2026-12-22',owner='a',zone='Asia/Karachi';
const row={id:'one',task_id:'task',status:'pending',title:'Unfinished',kind:'one_off',unavailable:false};
const base={owner_id:owner,profile_day:today,profile_timezone:zone,day,closed:true,rows:[row]};
describe('read-only previous day recovery',()=>{
 it('uses bounded calendar days, including year and leap-day boundaries',()=>{
  expect(recoveryDays('2027-01-02').slice(0,3)).toEqual(['2027-01-01','2026-12-31','2026-12-30']);
  expect(recoveryDays('2024-03-01')[0]).toBe('2024-02-29');
  expect(recoveryDays('invalid')).toEqual([]);
 });
 it('only accepts exact owner, calendar and date with complete unique statuses',()=>{
  const parsed=parseRecoverySnapshot(base,owner,today,zone,day)!;
  expect(recoveryTaskCounts(parsed.rows)).toEqual({pending:1,done:0,skipped:0});
  expect(parsed.closed).toBe(true);
  for(const bad of [{...base,owner_id:'b'},{...base,profile_day:'2026-12-24'},{...base,profile_timezone:'UTC'},{...base,day:today},{...base,rows:[row,row]},{...base,rows:[{...row,status:'unknown'}]},{...base,rows:[{...row,title:null}]}])expect(parseRecoverySnapshot(bad,owner,today,zone,day)).toBeNull();
  expect(parseRecoverySnapshot({...base,rows:[{...row,title:null,kind:null,unavailable:true}]},owner,today,zone,day)?.rows[0].unavailable).toBe(true);
 });
 it('requires an explicit eligible closed one-off review and a matching successor receipt',()=>{
  const eligible={...row,can_carry:true,carried_on:null,effort:2,important:true,duration_min:25};
  expect(parseRecoverySnapshot({...base,rows:[eligible]},owner,today,zone,day)?.rows[0].carryReview).toEqual({id:'one',title:'Unfinished',effort:2,important:true,durationMinutes:25});
  for(const changed of [{...eligible,status:'done'},{...eligible,kind:'routine'},{...eligible,unavailable:true},{...eligible,carried_on:today},{...eligible,effort:9},{...eligible,duration_min:0}])expect(parseRecoverySnapshot({...base,rows:[changed]},owner,today,zone,day)).toBeNull();
  expect(parseRecoverySnapshot({...base,closed:false,rows:[eligible]},owner,today,zone,day)).toBeNull();
  const carried=parseRecoverySnapshot({...base,rows:[{...eligible,can_carry:false,carried_on:today,unavailable:true}]},owner,today,zone,day);
  expect(carried?.rows[0].carriedOn).toBe(today);expect(carried?.rows[0].carryReview).toBeNull();
  const receipt={outcome:'carried',owner_id:owner,source_occurrence_id:'one',successor_task_id:'new-task',successor_occurrence_id:'new-occ',target_day:today};
  expect(parseCarryReceipt(receipt,owner,'one',today)).toEqual({sourceOccurrenceId:'one',successorTaskId:'new-task',successorOccurrenceId:'new-occ',targetDay:today});
  for(const changed of [{...receipt,owner_id:'b'},{...receipt,source_occurrence_id:'other'},{...receipt,target_day:day},{...receipt,successor_occurrence_id:'one'},{...receipt,outcome:'already_carried'}])expect(parseCarryReceipt(changed,owner,'one',today)).toBeNull();
 });
 it('shows separate versioned corrections without rewriting original counts or allowing stale carry',()=>{
  const corrected={...row,can_correct:true,correction_revision:1,corrected_status:'done',corrected_on:today,can_carry:false};
  const parsed=parseRecoverySnapshot({...base,rows:[corrected]},owner,today,zone,day)!;
  expect(parsed.rows[0].correction).toEqual({revision:1,status:'done',reportedOn:today});
  expect(recoveryTaskCounts(parsed.rows)).toEqual({pending:1,done:0,skipped:0});
  for(const bad of [{...corrected,correction_revision:0},{...corrected,corrected_status:'bad'},{...corrected,corrected_on:day},{...corrected,can_carry:true,effort:2,important:false,duration_min:25},{...corrected,carried_on:today}])
   expect(parseRecoverySnapshot({...base,rows:[bad]},owner,today,zone,day)).toBeNull();
  const review={id:'one',title:'Unfinished',original:'pending',previous:'pending',revision:0,reported:'done',requestId:'request'} as const;
  const receipt={id:'request',user_id:owner,review_zone:zone,review_day:today,source_day:day,occurrence_id:'one',reviewed_title:'Unfinished',original_status:'pending',reported_status:'done',revision:1};
  expect(parseHistoryCorrectionReceipt({outcome:'saved',receipt},owner,zone,today,day,review)).toBe(true);
  for(const bad of [{...receipt,user_id:'other'},{...receipt,revision:2},{...receipt,reported_status:'skipped'},{...receipt,id:'old'}])expect(parseHistoryCorrectionReceipt({outcome:'saved',receipt:bad},owner,zone,today,day,review)).toBe(false);
 });
 it('separates missed study and actual credited day from upcoming or other dates',()=>{
  const cards:ProjectCard[]=[{id:'c',kind:'exam',title:'Exam',dueDate:'2027-01-01',nextStep:'',progress:[],studyPlan:{targetMinutes:90,sessions:[
   {id:'missed',topic:'Arrays',day,minutes:30,complete:false,onAgenda:true},
   {id:'else',topic:'Other',day:today,minutes:20,complete:false,onAgenda:true},
   {id:'done',topic:'Done',day:'2026-12-21',completedOn:day,minutes:40,complete:true},
  ]}}];
  expect(recoveryStudy(cards,day)).toEqual({credited:40,missed:[{cardId:'c',sessionId:'missed',title:'Exam',topic:'Arrays',minutes:30,linked:true}]});
  expect(recoveryStudy(cards,today).missed).toHaveLength(1);
 });
 it('opens thirty exact past dates but never expands the seven-day mutation window',()=>{
  expect(historyDays(today)).toHaveLength(30);expect(historyDays(today).at(-1)).toBe('2026-11-23');expect(recoveryDays(today)).toHaveLength(7);
  const older='2026-12-11',value={...base,day:older,rows:[{...row,can_correct:false,can_carry:false,correction_revision:1,corrected_status:'done',corrected_on:'2026-12-12'}]};
  const parsed=parseRecoverySnapshot(value,owner,today,zone,older)!;
  expect(parsed.rows[0].correction).toEqual({revision:1,status:'done',reportedOn:'2026-12-12'});
  expect(parsed.rows[0].canCorrect).toBe(false);expect(parsed.rows[0].carryReview).toBeNull();
  expect(parseRecoverySnapshot({...value,rows:[{...value.rows[0],can_correct:true}]},owner,today,zone,older)).toBeNull();
  expect(parseRecoverySnapshot({...value,rows:[{...row,can_carry:true,effort:2,important:false,duration_min:25}]},owner,today,zone,older)).toBeNull();
  expect(parseRecoverySnapshot({...value,day:'2026-11-22'},owner,today,zone,'2026-11-22')).toBeNull();
 });
 it('resolves only explicit past history queries without guessing actions or partial dates',()=>{
  for(const [message,date] of [['What did I do yesterday?','2026-12-22'],['Which tasks did I finish 12 days ago?','2026-12-11'],['Show my Agenda history for December 11, 2026','2026-12-11'],['Open task history on 11 Dec 2026','2026-12-11'],['What did I complete the day before yesterday','2026-12-21'],['What did I miss 30 days ago','2026-11-23']])expect(pastHistoryIntent(message,today)).toEqual({kind:'day',day:date});
  for(const message of ['Show my history for 31 Feb 2026','What did I do last Monday?','Show my history for December 11','What did I do 0 days ago?'])expect(pastHistoryIntent(message,today)).toEqual({kind:'clarify'});
  expect(pastHistoryIntent('What did I do 31 days ago?',today)).toEqual({kind:'outside',day:'2026-11-22'});
  expect(pastHistoryIntent('Show my history for 2026-12-24',today)).toEqual({kind:'outside',day:'2026-12-24'});
  for(const message of ['Mark yesterday done','Review yesterday','I missed yesterday','Move my tasks to yesterday','What can I do tomorrow?','What did I do?'])expect(pastHistoryIntent(message,today)).toBeNull();
  expect(pastHistoryIntent('What did I do yesterday?','2024-03-01')).toEqual({kind:'day',day:'2024-02-29'});
 });
 it('only recognizes an explicit recovery request',()=>{
  expect(previousDayRecoveryIntent('Review yesterday!')).toBe(true);
  expect(previousDayRecoveryIntent('i missed yesterday')).toBe(true);
  expect(previousDayRecoveryIntent('mark yesterday done')).toBe(false);
 });
 it('summarizes exactly three dates without pretending missing or duplicate receipts are zero',()=>{
  const eligible={...row,can_carry:true,effort:2,important:false,duration_min:20};
  const snapshot=parseRecoverySnapshot({...base,rows:[eligible]},owner,today,zone,day)!;
  const nextDay='2026-12-21',empty=parseRecoverySnapshot({...base,day:nextDay,rows:[]},owner,today,zone,nextDay)!;
  const card:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2026-12-31',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[
   {id:'old',topic:'Old chapter',day,complete:false,minutes:30,onAgenda:true},
   {id:'done',topic:'Completed',day:nextDay,completedOn:day,complete:true,minutes:20,onAgenda:true},
   {id:'today',topic:'Today',day:today,complete:false,minutes:10,onAgenda:true}
  ]}};
  expect(recentRecoveryDates('2027-01-02')).toEqual(['2027-01-01','2026-12-31','2026-12-30']);
  expect(recentRecoverySummary([snapshot,empty],today,[card])).toEqual([
   {day,task:{done:0,pending:1,skipped:0,closed:true,eligible:1,corrected:0},study:{credited:20,unfinished:1}},
   {day:nextDay,task:{done:0,pending:0,skipped:0,closed:true,eligible:0,corrected:0},study:{credited:0,unfinished:0}},
   {day:'2026-12-20',task:null,study:{credited:0,unfinished:0}}
  ]);
  expect(recentRecoverySummary([snapshot,snapshot],today,null)[0]).toEqual({day,task:null,study:null});
  expect(recentRecoverySummary([],today,null).every(r=>r.task===null&&r.study===null)).toBe(true);
  expect(recentRecoveryDates('invalid')).toEqual([]);
 });
 it('recognizes explicit three-day read questions, never a request to move or mark work',()=>{
  for(const message of ['Review the last 3 days','Show my previous three days of Agenda history','Please open the past three days!'])expect(recentRecoveryIntent(message)).toBe(true);
  for(const message of ['Review yesterday','I missed 3 days','Mark last three days done','Show my progress for the last 3 days','Review the next three days','Review the last 30 days'])expect(recentRecoveryIntent(message)).toBe(false);
 });

});

describe('selected historical task focus',()=>{
 it('requires exact account, profile day, zone, date and unchanged historical occurrence identity',()=>{
  const selected:HistoricalTaskFocus={owner,today,zone,day,reported:'done',row:{id:'one',task_id:'task',day,title:'Unfinished',kind:'one_off',status:'pending',archived:false,minutes:25,important:false,clock:null,at:null,corrected_status:null,carried_on:null}};
  const actual=parseRecoverySnapshot(base,owner,today,zone,day)!.rows[0];
  expect(historicalTaskFocusCurrent(selected,owner,today,zone,day)).toBe(true);
  for(const [o,d,z,source] of [['other',today,zone,day],[owner,'2026-12-24',zone,day],[owner,today,'UTC',day],[owner,today,zone,'2026-12-21']])expect(historicalTaskFocusCurrent(selected,o,d,z,source)).toBe(false);
  expect(sameHistoricalTaskFocus(selected,actual)).toBe(true);
  for(const changed of [{...actual,id:'other'},{...actual,taskId:'other'},{...actual,title:'Revised'},{...actual,status:'done' as const},{...actual,unavailable:true},{...actual,kind:'routine' as const},{...actual,carriedOn:today},{...actual,correction:{status:'done' as const,reportedOn:today,revision:1}}])expect(sameHistoricalTaskFocus(selected,changed)).toBe(false);
 });
});
