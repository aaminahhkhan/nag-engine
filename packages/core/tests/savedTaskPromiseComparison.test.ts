import {describe,it,expect} from 'vitest';
import {parseSavedTaskPromiseComparison,type SavedTaskPromiseComparison} from '../src/promises/savedTaskPromiseComparison';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(1),promise=id(2),today='2026-12-24',prior='2026-12-21',zone='Asia/Karachi';
const original={id:id(3),day:prior,result:'broken' as const,trustDelta:-2};
const record:SavedTaskPromiseComparison={owner_id:owner,promise_id:promise,result_id:original.id,result_date:prior,original_result:'broken',original_delta:-2,review_day:today,zone,rule:'all',start_day:prior,end_day:prior,scope_status:'available',target:null,cutoff:null,source_task_id:null,contract_start:'2026-12-01T00:00:00+05:00',rows:[{occurrence_id:id(4),task_id:id(5),day:prior,title:'Reading',title_source:'current',canonical_status:'pending',completed_at:null,evidence:'not_completed',personal_report:{revision:2,recorded_at:today+'T10:00:00+05:00',reviewed_title:'Reading yesterday',original_status:'pending',reported_status:'done'}},{occurrence_id:id(6),task_id:id(7),day:prior,title:'Removed notes',title_source:'personal_report',canonical_status:null,completed_at:null,evidence:'source_unavailable',personal_report:{revision:1,recorded_at:today+'T10:00:00+05:00',reviewed_title:'Removed notes',original_status:'pending',reported_status:'done'}}]};
const parse=(v:unknown)=>parseSavedTaskPromiseComparison(v,owner,promise,today,zone,original);
describe('stored task promise and personal history comparison',()=>{
 it('keeps actual pending and orphaned self-report separate',()=>{
  expect(parse(record)).toEqual(record);expect(record.rows[0].canonical_status).toBe('pending');
  expect(parse({...record,rows:[{...record.rows[0],evidence:'saved_completion'}]})).toBeNull();
  expect(parse({...record,rows:[{...record.rows[1],personal_report:null}]})).toBeNull();
 });
 it('rejects wrong result/owner, duplicate rows, changed dates, invalid revision and partial no-record response',()=>{
  expect(parse({...record,owner_id:id(9)})).toBeNull();expect(parse({...record,original_delta:0})).toBeNull();
  expect(parse({...record,rows:[record.rows[0],record.rows[0]]})).toBeNull();
  expect(parse({...record,rows:[{...record.rows[0],day:'2026-12-22'}]})).toBeNull();
  expect(parse({...record,rows:[{...record.rows[0],personal_report:{...record.rows[0].personal_report,revision:0}}]})).toBeNull();
  expect(parse({...record,scope_status:'no_records'})).toBeNull();
  expect(parse({...record,scope_status:'no_records',rows:[]})).not.toBeNull();
 });
 it('checks selected source and exact saved deadline timing',()=>{
  const row={...record.rows[0],canonical_status:'done',completed_at:prior+'T09:00:00+05:00',evidence:'after_cutoff'};
  const deadline={...record,rule:'deadline',cutoff:prior+'T08:00:00+05:00',source_task_id:row.task_id,target:1,rows:[row]};
  expect(parse(deadline)).not.toBeNull();expect(parse({...deadline,source_task_id:id(99)})).toBeNull();
  expect(parse({...deadline,rows:[{...row,evidence:'saved_completion'}]})).toBeNull();
 });
});
