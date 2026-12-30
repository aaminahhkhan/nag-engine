import {describe,it,expect} from 'vitest';
import {parseRoutineHistory,summarizeRoutineHistory,type RoutineHistorySource,progressHistoryDays} from '../src';
const owner='00000000-0000-4000-8000-000000000101',source:RoutineHistorySource={id:'00000000-0000-4000-8000-000000000102',revision:'00000000-0000-4000-8000-000000000103',title:'Read'},today='2026-12-23',zone='Asia/Karachi';
const days=progressHistoryDays(today,7).map(day=>({day,occurrence_id:null as string|null,status:null as string|null,corrected_status:null as string|null}));
days[2]={...days[2],occurrence_id:'00000000-0000-4000-8000-000000000104',status:'skipped',corrected_status:'done'};
days[4]={...days[4],occurrence_id:'00000000-0000-4000-8000-000000000105',status:'done'};
days[6]={...days[6],occurrence_id:'00000000-0000-4000-8000-000000000106',status:'pending'};
const payload={owner_id:owner,today,zone,task_id:source.id,revision:source.revision,title:source.title,window_days:7,days};
const parse=(p:unknown)=>parseRoutineHistory(p,owner,today,zone,source,7);
describe('exact saved routine history',()=>{
 it('keeps missing dates and personal corrections separate from original status counts',()=>{
  const result=parse(payload)!;expect(summarizeRoutineHistory(result.days)).toEqual({done:1,pending:1,skipped:1,noRecord:4,corrected:1});
  expect(result.days[2].correctedStatus).toBe('done');expect(result.days[2].status).toBe('skipped');
 });
 it('refuses different owner, revision, dates or incomplete results',()=>{
  for(const key of ['owner_id','today','zone','task_id','revision','title','window_days'])expect(parse({...payload,[key]:'wrong'})).toBeNull();
  expect(parse({...payload,days:days.slice(1)})).toBeNull();
  expect(parse({...payload,days:[...days].reverse()})).toBeNull();
 });
 it('refuses duplicate occurrences, invented statuses or a correction for today',()=>{
  expect(parse({...payload,days:days.map((r,i)=>i===4?{...r,occurrence_id:days[2].occurrence_id}:r)})).toBeNull();
  expect(parse({...payload,days:days.map((r,i)=>i===0?{...r,status:'pending'}:r)})).toBeNull();
  expect(parse({...payload,days:days.map((r,i)=>i===6?{...r,corrected_status:'done'}:r)})).toBeNull();
 });
});
