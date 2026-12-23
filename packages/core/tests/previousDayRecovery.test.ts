import {describe,expect,it} from 'vitest';
import {parseRecoverySnapshot,previousDayRecoveryIntent,recoveryDays,recoveryStudy,recoveryTaskCounts} from '../src/planner/previousDayRecovery';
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
