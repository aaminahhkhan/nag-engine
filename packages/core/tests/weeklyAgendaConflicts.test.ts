import {describe,it,expect} from 'vitest';
import {inspectWeeklyAgendaConflicts,weeklyOverlapIntent} from '../src/planner/weeklyAgendaConflicts';
import type {AgendaPlanSnapshot,AgendaPlanSource} from '../src/planner/agendaBatchSchedule';
import type {NamedStudyBlock} from '../src/planner/taskMove';
import type {ProjectCard} from '../src/planner/projects';
const owner='00000000-0000-4000-8000-000000000001',today='2026-12-23',zone='UTC',now=new Date(today+'T11:00:00Z');
const iso=(day:string,t:string)=>day+'T'+t+':00.000Z';
const dates=Array.from({length:7},(_,i)=>new Date(Date.parse(today+'T00:00Z')+i*86400000).toISOString().slice(0,10));
const row=(n:number,day:string,clock:string|null,minutes:number|null):AgendaPlanSource=>({id:'task-'+n,task_id:'t-'+n,title:'Task '+n,day,clock,at:clock?iso(day,clock):null,minutes,kind:'one_off',important:false,locked:false,virtual:false});
const snapshots=()=>dates.map(day=>({owner_id:owner,today,zone,day,at:now.toISOString(),rows:[]} as AgendaPlanSnapshot));
const block=(id:string,day:string,start:string,end:string,domain:NamedStudyBlock['domain']='study'):NamedStudyBlock=>({id,title:id,starts_at:iso(day,start),ends_at:iso(day,end),domain});
describe('weekly overlap review',()=>{
 it('recognizes exact whole-week read requests, never compound changes',()=>{
  for(const text of ['Do I have any schedule conflicts this week?','Show my time overlaps for the next seven days','Please check clashes in the next 7 days.','Review overlapping commitments this week'])expect(weeklyOverlapIntent(text),text).toBe(true);
  for(const text of ['Do I have any schedule conflicts tomorrow?','Move my clashes this week','Check time overlaps this week and move the tasks','I have a busy week','Plan tasks this week','Check clashes next week'])expect(weeklyOverlapIntent(text),text).toBe(false);
 });
 it('keeps dated overlap and uncertain days separate with no inferred free time or duplicate total',()=>{
  const s=snapshots();s[0].rows=[row(1,dates[0],'10:00',30),row(2,dates[0],'10:15',30)]; // elapsed
  s[1].rows=[row(3,dates[1],'10:00',60),row(4,dates[1],'10:30',30),row(5,dates[1],null,20)];
  s[2].rows=[row(6,dates[1],'23:30',90),row(7,dates[2],'00:30',60)];
  s[3].rows=[row(8,dates[3],'12:00',null)];
  const privateBlock=block('secret name and dose',dates[1],'10:45','10:46','medication');
  const before=JSON.stringify([s,privateBlock]);const r=inspectWeeklyAgendaConflicts(s,now,[privateBlock]);
  if('error'in r)throw Error(r.error);
  expect(r.conflictDays).toBe(2);expect(r.uncertainDays).toBe(1);expect(r.days.map(d=>d.day)).toEqual(dates);
  expect(r.days[0]).toMatchObject({review:{pairCount:0,timedCount:0}});expect(r.days[1]).toMatchObject({review:{pairCount:3,timedCount:3}});
  expect(r.days[2]).toMatchObject({review:{pairCount:1,conflicts:[{startAt:iso(dates[2],'00:30'),endAt:iso(dates[2],'01:00')}]}});expect(r.days[3]).toMatchObject({review:{pairCount:0,needsDetails:[{id:'task-8',title:'Task 8'}]}});
  expect(JSON.stringify(r)).not.toContain('secret name');expect(JSON.stringify(r)).toContain('Private reminder');expect(JSON.stringify([s,privateBlock])).toBe(before);
 });
 it('counts the same midnight-spanning pair on two dates, not as a unique weekly pair total',()=>{
  const s=snapshots(),a=row(1,dates[1],'23:30',90),b=row(2,dates[1],'23:45',90);
  s[1].rows=[a,b];s[2].rows=[a,b];s[3].rows=[row(3,dates[3],'22:00',null)];s[4].rows=s[3].rows;
  const r=inspectWeeklyAgendaConflicts(s,now,[]);
  if('error'in r)throw Error(r.error);
  expect(r.conflictDays).toBe(2);expect(r.uncertainDays).toBe(2);
  expect(r.days[1]).toMatchObject({review:{pairCount:1,conflicts:[{startAt:iso(dates[1],'23:45'),endAt:iso(dates[2],'00:00')}]}});expect(r.days[2]).toMatchObject({review:{pairCount:1,conflicts:[{startAt:iso(dates[2],'00:00'),endAt:iso(dates[2],'01:00')}]}});expect(r.days[4]).toMatchObject({review:{pairCount:0,needsDetails:[{id:'task-3',title:'Task 3'}]}});
 });
 it('only the real DST transition date is marked unverified, never guessed as 24 hours',()=>{
  const today='2026-03-07',zone='America/New_York',at='2026-03-07T16:00:00.000Z',days=Array.from({length:7},(_,i)=>new Date(Date.parse(today+'T00:00Z')+i*86400000).toISOString().slice(0,10));
  const r=inspectWeeklyAgendaConflicts(days.map(day=>({owner_id:owner,today,zone,at,day,rows:[]})),new Date(at),[]);
  if('error'in r)throw Error(r.error);
  expect(r.uncertainDays).toBe(1);expect(r.days[1]).toHaveProperty('error');expect(r.days[2]).toMatchObject({review:{pairCount:0}});
 });
 it('fails the entire review for unordered, missing, foreign, inconsistent or stale snapshots',()=>{
  const base=snapshots();for(const bad of [base.slice(0,6),[base[1],base[0],...base.slice(2)],[...base.slice(0,6),{...base[6],owner_id:'wrong'}],[...base.slice(0,6),{...base[6],at:iso(today,'12:00')}],[...base.slice(0,6),{...base[6],zone:'Asia/Karachi'}]])expect(inspectWeeklyAgendaConflicts(bad,now,[])).toHaveProperty('error');
  expect(inspectWeeklyAgendaConflicts(base,new Date(iso(dates[1],'12:00')),[])).toHaveProperty('error');
 });
 it('shows running focus today as unverified without hiding the remaining dates',()=>{
  const r=inspectWeeklyAgendaConflicts(snapshots(),now,[],[{focusSession:{endAtMs:now.getTime()+60000}} as ProjectCard]);
  if('error'in r)throw Error(r.error);expect(r.uncertainDays).toBe(1);expect(r.days[0]).toHaveProperty('error');expect(r.days[1]).toMatchObject({review:{pairCount:0}});
 });
});
