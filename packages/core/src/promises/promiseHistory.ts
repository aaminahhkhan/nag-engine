import {validProjectDate} from '../planner/projects';
export type PromiseHistoryRow={id:string;day:string;result:'kept'|'broken';trustDelta:number};
export type PromiseHistory={rows:PromiseHistoryRow[];more:boolean};
/** The stored result is a historical receipt, not a recomputation from today's
 * checklist. The saved trust delta may be zero because of ceilings/caps. */
export function parsePromiseHistory(rows:unknown,owner:string,promiseId:string):PromiseHistory|null{
 if(!owner||!promiseId||!Array.isArray(rows)||rows.length>31)return null;
 const out:PromiseHistoryRow[]=[],ids=new Set<string>();let prior:string|null=null;
 for(const entry of rows){
  if(!entry||typeof entry!=='object')return null;
  const r=entry as Record<string,unknown>;
  if(r.user_id!==owner||r.promise_id!==promiseId||typeof r.id!=='string'||!r.id||ids.has(r.id)||
    typeof r.result_date!=='string'||!validProjectDate(r.result_date)||
    prior!==null&&r.result_date>=prior||(r.result!=='kept'&&r.result!=='broken')||typeof r.trust_delta!=='number'||!Number.isSafeInteger(r.trust_delta))return null;
  ids.add(r.id);prior=r.result_date;out.push({id:r.id,day:r.result_date,result:r.result,trustDelta:r.trust_delta});
 }
 return {rows:out.slice(0,30),more:out.length>30};
}
