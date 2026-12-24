import {describe,it,expect} from 'vitest';
import {parseChatRoutineEdit,matchingRoutineSources,parseLiveRoutineSources,sameRoutineSources,editableRoutineSource,type EditableTask} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),today='2026-12-24',zone='Asia/Karachi';
const task:EditableTask={task_id:id(2),kind:'routine',title:'Read notes',effort:2,important:false,duration_min:20,routineScheduleTime:'09:30:00',schedule_time:'09:30:00',routineDays:[1,5],routineStartDate:'2026-12-01',routineRevision:id(3)};
const row={id:task.task_id,user_id:owner,archived_at:null,kind:task.kind,title:task.title,effort:task.effort,important:task.important,duration_min:task.duration_min,schedule_time:task.schedule_time,recurrence:{days:task.routineDays},routine_start_date:task.routineStartDate,offline_revision:task.routineRevision};
describe('explicit X routine series edit',()=>{
 it('recognizes review-only, exact clocks, repeat days and explicit clear',()=>{
  expect(parseChatRoutineEdit('Edit routine: Read notes')).toEqual({kind:'review',request:{title:'Read notes',proposal:{}}});
  expect(parseChatRoutineEdit('Change my routine Read notes to 7 pm')).toEqual({kind:'review',request:{title:'Read notes',proposal:{clock:'19:00'}}});
  expect(parseChatRoutineEdit('change routine: "Read notes" to every Monday and Friday at 7 pm')).toEqual({kind:'review',request:{title:'Read notes',proposal:{days:[1,5],clock:'19:00'}}});
  expect(parseChatRoutineEdit('Change routine: Read notes to untimed')).toEqual({kind:'review',request:{title:'Read notes',proposal:{clock:null}}});
  expect(parseChatRoutineEdit('Change routine: Read notes to 19:00.')).toEqual({kind:'review',request:{title:'Read notes',proposal:{clock:'19:00'}}});
  expect(parseChatRoutineEdit('Change routine: Read notes to weekends')).toEqual({kind:'review',request:{title:'Read notes',proposal:{days:[6,7]}}});
 });
 it('clarifies unsafe or unclear targets instead of creating or guessing',()=>{
  for(const input of ['Edit routine','Change routine: Read notes to 7','Change routine Read notes to tomorrow','Move routine Read notes to every Monday and Monday','Edit routine: Read notes at 7','Edit routine: notes; create task'])expect(parseChatRoutineEdit(input),input).toEqual({kind:'clarify'});
  expect(parseChatRoutineEdit('Add routine: Read notes daily')).toBeNull();
  expect(parseChatRoutineEdit('Move Read notes to tomorrow')).toBeNull();
 });
 it('matches only exact active routines, preserves duplicate matches and series revision',()=>{
  const other={...task,task_id:id(4),routineRevision:id(5),schedule_time:'13:30:00',routineScheduleTime:'13:30:00'};
  const matches=matchingRoutineSources([other,{...task,kind:'one_off'},task],'read  NOTES',owner,today,zone)!;
  expect(matches.map(x=>x.id)).toEqual([id(2),id(4)]);
  expect(editableRoutineSource(matches[0])).toEqual(task);
  expect(matchingRoutineSources([task],'Read',owner,today,zone)).toEqual([]);
  expect(matchingRoutineSources([{...task,routineRevision:undefined}],task.title,owner,today,zone)).toBeNull();
  expect(matchingRoutineSources([task,task],task.title,owner,today,zone)).toBeNull();
 });
 it('rejects foreign, archived, changed and partial live records',()=>{
  const source=matchingRoutineSources([task],task.title,owner,today,zone)!;
  expect(sameRoutineSources(source,parseLiveRoutineSources([row],owner,today,zone,task.title)!)).toBe(true);
  expect(sameRoutineSources(source,parseLiveRoutineSources([{...row,offline_revision:id(9)}],owner,today,zone,task.title)!)).toBe(false);
  for(const changed of [{...row,user_id:id(9)},{...row,archived_at:'2026-12-24'}, {...row,routine_start_date:undefined}])expect(parseLiveRoutineSources([changed],owner,today,zone,task.title)).toBeNull();
  expect(parseLiveRoutineSources(Array(501).fill(row),owner,today,zone,task.title)).toBeNull();
 });
});
