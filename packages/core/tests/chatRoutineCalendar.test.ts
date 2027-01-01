import {describe,it,expect} from 'vitest';
import {routineCalendarIntent,matchingRoutineCalendarSources,parseLiveRoutineCalendarSources,sameRoutineCalendarSources,routineCalendarChoicesDistinct,type EditableTask} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(1);
const task:EditableTask={task_id:id(2),kind:'routine',title:'Read notes',effort:2,important:false,duration_min:25,routineScheduleTime:'09:30:00',schedule_time:'09:30:00',routineDays:[1,5],routineStartDate:'2026-12-01',routineRevision:id(3)};
const row={id:task.task_id,user_id:owner,title:task.title,kind:'routine',effort:2,important:false,schedule_time:'09:30:00',duration_min:25,recurrence:{days:[1,5]},routine_start_date:'2026-12-01',offline_revision:id(3),archived_at:null};
describe('explicit exact routine calendar reader',()=>{
 it('distinguishes read-only upcoming and history from editing or unrelated conversation',()=>{
  expect(routineCalendarIntent('Show routine calendar for Read notes.')).toEqual({kind:'read',query:{title:'Read notes',mode:'schedule',window:7}});
  expect(routineCalendarIntent('Show me history of my routine Read notes for the last 14 days')).toEqual({kind:'read',query:{title:'Read notes',mode:'history',window:14}});
  expect(routineCalendarIntent('Routine schedule: Read notes | 30 days')).toEqual({kind:'read',query:{title:'Read notes',mode:'schedule',window:30}});
  expect(routineCalendarIntent('Routine history: “Notes for the next 7 days”')).toEqual({kind:'read',query:{title:'Notes for the next 7 days',mode:'history',window:7}});
  for(const text of ['Edit routine: Read notes','I have a routine','Show prayer history','Show my progress'])expect(routineCalendarIntent(text)).toBeNull();
  for(const text of ['Routine history','Routine calendar: Read notes | 90 days','Show history of routine Read notes for next 14 days','Routine calendar: Read notes; Other','Routine history: Read notes for last week'])expect(routineCalendarIntent(text)).toEqual({kind:'clarify'});
 });
 it('recognizes all-active routine progress separately from the named reader and clarifies ambiguous periods',()=>{
  for(const [message,window] of [['How did my routines go in the last 7 days?',7],['Show my routine history for the last 7 days',7],['Review all my habit progress over the past fourteen days',14],['Routine progress',7],['How are my habits doing for the last 30 days?',30]] as const)expect(routineCalendarIntent(message)).toEqual({kind:'read',query:{title:'',mode:'overview',window}});
  for(const message of ['How did my routines go in the last 90 days?','Show my routine history for next 7 days','How did my routines go this week?','Show my routine history for last week'])expect(routineCalendarIntent(message)).toEqual({kind:'clarify'});
  expect(routineCalendarIntent('Routine history: “The last 7 days”')).toEqual({kind:'read',query:{title:'The last 7 days',mode:'history',window:7}});
  const second={...task,task_id:id(4),routineRevision:id(5),title:'Another habit'};
  const secondRow={...row,id:id(4),offline_revision:id(5),title:'Another habit'};
  const all=matchingRoutineCalendarSources([task,second],null)!;
  expect(all.map(r=>r.source.id)).toEqual([id(4),id(2)]);
  expect(sameRoutineCalendarSources(all,parseLiveRoutineCalendarSources([row,secondRow],owner,null)!)).toBe(true);
  expect(parseLiveRoutineCalendarSources([row,{...secondRow,user_id:id(9)}],owner,null)).toBeNull();
  expect(parseLiveRoutineCalendarSources([row,{...secondRow,archived_at:'2026-12-01'}],owner,null)).toBeNull();
 });
 it('requires complete exact-name, same owner, no duplicate ID and matches original source revisions',()=>{
  const local=matchingRoutineCalendarSources([task], ' READ  NOTES ')!;
  const live=parseLiveRoutineCalendarSources([row],owner,'Read notes')!;
  expect(sameRoutineCalendarSources(local,live)).toBe(true);
  expect(parseLiveRoutineCalendarSources([{...row,user_id:id(9)}],owner,'Read notes')).toBeNull();
  expect(parseLiveRoutineCalendarSources([row,row],owner,'Read notes')).toBeNull();
  expect(parseLiveRoutineCalendarSources([{...row,archived_at:'2026-12-01'}],owner,'Read notes')).toBeNull();
  expect(parseLiveRoutineCalendarSources(Array(501).fill(row),owner,'Read notes')).toBeNull();
  expect(matchingRoutineCalendarSources([task,task],'Read notes')).toBeNull();
  expect(matchingRoutineCalendarSources([task],'Read')).toEqual([]);
  expect(sameRoutineCalendarSources(local,parseLiveRoutineCalendarSources([{...row,offline_revision:id(4)}],owner,'Read notes')!)).toBe(false);
 });
 it('keeps an unresolved repeat pattern readable and refuses ambiguous indistinguishable choices',()=>{
  const unresolved={...task,routineDays:null,routineStartDate:null};
  expect(matchingRoutineCalendarSources([unresolved],'Read notes')?.[0].source.days).toBeNull();
  expect(parseLiveRoutineCalendarSources([{...row,recurrence:{days:[]},routine_start_date:null}],owner,'Read notes')?.[0].source.startDay).toBeNull();
  const duplicates=matchingRoutineCalendarSources([task,{...task,task_id:id(4),routineRevision:id(5)}],'Read notes')!;
  expect(routineCalendarChoicesDistinct(duplicates)).toBe(false);
  const different=matchingRoutineCalendarSources([task,{...task,task_id:id(4),routineRevision:id(5),duration_min:45}],'Read notes')!;
  expect(routineCalendarChoicesDistinct(different)).toBe(true);
 });
});
