import {describe,expect,it} from 'vitest';
import {parseCarryReceipt,parseHistoryCorrectionReceipt,parseRecoverySnapshot,previousDayRecoveryIntent,recoveryDays,recoveryStudy,recoveryTaskCounts} from '../src/planner/previousDayRecovery';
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
 it('only recognizes an explicit recovery request',()=>{
  expect(previousDayRecoveryIntent('Review yesterday!')).toBe(true);
  expect(previousDayRecoveryIntent('i missed yesterday')).toBe(true);
  expect(previousDayRecoveryIntent('mark yesterday done')).toBe(false);
 });
});
