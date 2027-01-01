import {describe,it,expect} from 'vitest';
import {parseStoppedRoutineHistory,parseStoppedRoutineCalendarSources,routineCalendarIntent,summarizeRoutineHistory} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(1),today='2026-12-23',source={id:id(2),revision:id(3),title:'Read notes'};
const row={id:source.id,user_id:owner,title:source.title,kind:'routine',effort:2,important:false,schedule_time:'09:30:00',duration_min:25,recurrence:{days:[1,5]},routine_start_date:'2026-12-01',offline_revision:source.revision,archived_at:'2026-12-22T12:00:00Z'};
const occurrence={id:id(4),user_id:owner,task_id:source.id,occurrence_date:'2026-12-20',status:'skipped'};
const correction={user_id:owner,occurrence_id:occurrence.id,task_id:source.id,source_day:occurrence.occurrence_date,original_status:'skipped',reported_status:'done',revision:2};
describe('stopped history',()=>{
 it('recognizes only explicit stopped history or exact-name read with supported durations',()=>{
  for(const [text,window] of [['Show my stopped routine history for the last 14 days',14],['Archived habit history',7],['Review all my ended routines history over the past thirty days',30]] as const)
   expect(routineCalendarIntent(text)).toEqual({kind:'read',query:{title:'',mode:'stopped',window}});
  expect(routineCalendarIntent('Stopped routine history: Read notes | 14 days')).toEqual({kind:'read',query:{title:'Read notes',mode:'stopped',window:14}});
  expect(routineCalendarIntent('Show my stopped routine history for next 7 days')).toEqual({kind:'clarify'});
  expect(routineCalendarIntent('Stop routine: Read notes')).toBeNull();
 });
 it('validates all archive sources before a named subset, refuses active/foreign/duplicate/invalid/overflow',()=>{
  const parsed=parseStoppedRoutineCalendarSources([row],owner,'Read notes')!;
  expect(parsed[0].archivedAt).toBe(row.archived_at);
  expect(parseStoppedRoutineCalendarSources([row],owner,'Other')).toEqual([]);
  for(const malformed of [[{...row,archived_at:null}],[row,{...row,id:id(8),user_id:id(9),title:'Other'}],[row,row],[{...row,archived_at:'2026-12-22'}],Array(501).fill(row)])
   expect(parseStoppedRoutineCalendarSources(malformed,owner,'Read notes')).toBeNull();
 });
 it('keeps original and latest correction separate, and absent dates unknown',()=>{
  const older={...correction,revision:1,reported_status:'pending'};
  const history=parseStoppedRoutineHistory([occurrence],[correction,older],owner,today,'UTC',source,7)!;
  expect(history.days.find(d=>d.day===occurrence.occurrence_date)).toEqual({day:occurrence.occurrence_date,occurrenceId:occurrence.id,status:'skipped',correctedStatus:'done'});
  expect(summarizeRoutineHistory(history.days)).toEqual({done:0,pending:0,skipped:1,noRecord:6,corrected:1});
  expect(parseStoppedRoutineHistory([],[],owner,today,'UTC',source,30)?.days.length).toBe(30);
 });
 it('refuses incomplete or foreign scope, orphan, status mismatch, duplicate revision and date',()=>{
  for(const bad of [[{...correction,user_id:id(9)}],[{...correction,task_id:id(9)}],[{...correction,occurrence_id:id(9)}],[{...correction,original_status:'done'}],[correction,correction],Array(501).fill(correction)])
   expect(parseStoppedRoutineHistory([occurrence],bad,owner,today,'UTC',source,7)).toBeNull();
  for(const bad of [[{...occurrence,user_id:id(9)}],[{...occurrence,occurrence_date:'2026-11-01'}],[occurrence,{...occurrence,id:id(5)}],[{...occurrence,status:'invalid'}]])
   expect(parseStoppedRoutineHistory(bad,[],owner,today,'UTC',source,7)).toBeNull();
 });
});
