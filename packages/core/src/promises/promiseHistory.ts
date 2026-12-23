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

/** A correction preserves the original saved receipt and can never award Trust. */
export type VowCorrection={id:string;resultId:string;day:string;result:'kept'|'broken';trustDelta:number;originalResult:'kept'|'broken';originalTrustDelta:number};
export function parseVowCorrection(raw:unknown,owner:string,promiseId:string):VowCorrection|null{
 if(!raw||typeof raw!=='object'||!owner||!promiseId)return null;
 const r=raw as Record<string,unknown>;
 if(r.user_id!==owner||r.promise_id!==promiseId||typeof r.id!=='string'||!r.id||typeof r.result_id!=='string'||!r.result_id||
    typeof r.result_date!=='string'||!validProjectDate(r.result_date)||(r.result!=='kept'&&r.result!=='broken')||
    (r.original_result!=='kept'&&r.original_result!=='broken')||r.result===r.original_result||
    (r.original_trust_delta!==0&&r.original_trust_delta!==1)||(r.original_result==='broken'&&r.original_trust_delta!==0)||(r.trust_delta!==0&&r.trust_delta!==-1)||
    (r.trust_delta===-1&&(r.original_result!=='kept'||r.original_trust_delta!==1)))return null;
 return {id:r.id,resultId:r.result_id,day:r.result_date,result:r.result,trustDelta:r.trust_delta,originalResult:r.original_result,originalTrustDelta:r.original_trust_delta};
}
export function parseHistoryCorrections(raw:unknown,owner:string,promiseId:string,rows:readonly PromiseHistoryRow[]):VowCorrection[]|null{
 if(!Array.isArray(raw)||raw.length>rows.length)return null;
 const seen=new Set<string>(),out:VowCorrection[]=[];
 for(const item of raw){const correction=parseVowCorrection(item,owner,promiseId);
  const original=correction&&rows.find(row=>row.id===correction.resultId);
  if(!correction||!original||seen.has(correction.resultId)||original.day!==correction.day||original.result!==correction.originalResult||original.trustDelta!==correction.originalTrustDelta)return null;
  seen.add(correction.resultId);out.push(correction);
 }
 return out;
}
