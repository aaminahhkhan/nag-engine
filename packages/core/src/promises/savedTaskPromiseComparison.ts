import {validProjectDate} from '../planner/projects';
import type {PromiseHistoryRow} from './promiseHistory';
type Status='pending'|'done'|'skipped';
type Evidence='source_unavailable'|'not_completed'|'unknown_time'|'before_promise'|'after_cutoff'|'saved_completion';
type Rule='all'|'count'|'selected'|'deadline'|'weekly'|'unknown';
type Scope='available'|'rule_unavailable'|'no_records'|'too_many';
export type TaskPersonalReport={revision:number;recorded_at:string;reviewed_title:string;original_status:Status;reported_status:Status};
export type TaskComparisonRow={occurrence_id:string;task_id:string;day:string;title:string|null;title_source:'current'|'personal_report'|'unavailable';canonical_status:Status|null;completed_at:string|null;evidence:Evidence;personal_report:TaskPersonalReport|null};
export type SavedTaskPromiseComparison={owner_id:string;promise_id:string;result_id:string;result_date:string;original_result:'kept'|'broken';original_delta:number;review_day:string;zone:string;rule:Rule;start_day:string;end_day:string;scope_status:Scope;target:number|null;cutoff:string|null;source_task_id:string|null;contract_start:string;rows:TaskComparisonRow[]};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date=(v:unknown):v is string=>typeof v==='string'&&validProjectDate(v);
const instant=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const status=(v:unknown):v is Status=>v==='pending'||v==='done'||v==='skipped';
const title=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=400;
export function parseSavedTaskPromiseComparison(raw:unknown,owner:string,promise:string,today:string,zone:string,original:PromiseHistoryRow):SavedTaskPromiseComparison|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>;
 if(r.owner_id!==owner||r.promise_id!==promise||r.result_id!==original.id||r.result_date!==original.day||r.original_result!==original.result||
  r.original_delta!==original.trustDelta||r.review_day!==today||r.zone!==zone||!date(today)||!date(r.start_day)||r.end_day!==original.day||!date(r.end_day)||
  r.end_day>=today||r.start_day>r.end_day||!instant(r.contract_start)||!['available','rule_unavailable','no_records','too_many'].includes(String(r.scope_status))||
  !['all','count','selected','deadline','weekly','unknown'].includes(String(r.rule))||r.target!==null&&(!Number.isSafeInteger(r.target)||Number(r.target)<1||Number(r.target)>25)||
  r.cutoff!==null&&!instant(r.cutoff)||r.source_task_id!==null&&!uuid(r.source_task_id)||!Array.isArray(r.rows)||r.rows.length>100)return null;
 if(r.rule!=='weekly'&&r.start_day!==r.end_day||Date.parse(r.end_day+'T00:00Z')-Date.parse(r.start_day+'T00:00Z')>6*86400000)return null;
 if(r.scope_status==='available'?(r.rows.length===0||r.rule==='unknown'||(['selected','deadline','weekly'].includes(String(r.rule))&&!r.source_task_id)||r.rule==='deadline'&&!r.cutoff):r.rows.length!==0)return null;
 const rows:TaskComparisonRow[]=[],seen=new Set<string>();let prev='';
 for(const item of r.rows){
  if(!item||typeof item!=='object'||!uuid(item.occurrence_id)||seen.has(item.occurrence_id)||!uuid(item.task_id)||r.source_task_id!==null&&item.task_id!==r.source_task_id||
   !date(item.day)||item.day<r.start_day||item.day>r.end_day||item.day<prev||!['current','personal_report','unavailable'].includes(item.title_source)||
   (item.title_source==='unavailable'?item.title!==null:!title(item.title))||item.canonical_status!==null&&!status(item.canonical_status)||item.completed_at!==null&&!instant(item.completed_at))return null;
  const evidence:Evidence=item.canonical_status===null?'source_unavailable':item.canonical_status!=='done'?'not_completed':item.completed_at===null?'unknown_time':
   Date.parse(item.completed_at)<Date.parse(r.contract_start)?'before_promise':r.cutoff!==null&&Date.parse(item.completed_at)>Date.parse(r.cutoff as string)?'after_cutoff':'saved_completion';
  if(item.evidence!==evidence||item.canonical_status===null&&item.completed_at!==null)return null;
  let report:TaskPersonalReport|null=null;
  if(item.personal_report!==null){
   const p=item.personal_report;
   if(!p||typeof p!=='object'||!Number.isSafeInteger(p.revision)||p.revision<1||!instant(p.recorded_at)||!title(p.reviewed_title)||!status(p.original_status)||!status(p.reported_status))return null;
   if(item.title_source==='personal_report'&&item.title!==p.reviewed_title)return null;
   report={revision:p.revision,recorded_at:p.recorded_at,reviewed_title:p.reviewed_title,original_status:p.original_status,reported_status:p.reported_status};
  }
  if(item.canonical_status===null&&!report||item.title_source==='personal_report'&&!report)return null;
  rows.push({occurrence_id:item.occurrence_id,task_id:item.task_id,day:item.day,title:item.title,title_source:item.title_source,canonical_status:item.canonical_status,completed_at:item.completed_at,evidence,personal_report:report});seen.add(item.occurrence_id);prev=item.day;
 }
 return {...r,rows} as SavedTaskPromiseComparison;
}
