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

export type PrayerEvidenceReview={ownerId:string;promiseId:string;resultId:string;day:string;originalResult:'kept'|'broken';originalTrustDelta:number;observedResult:'kept'|'broken'|null;alreadyCorrected:boolean;maxCompensation:number};
export type PrayerEvidenceCorrection={id:string;resultId:string;day:string;originalResult:'kept'|'broken';originalTrustDelta:number;result:'kept'|'broken';trustDelta:number};
const validReceiptDelta=(row:PromiseHistoryRow)=>Number.isInteger(row.trustDelta)&&Math.abs(row.trustDelta)<=100&&(row.result==='kept'?row.trustDelta>=0:row.trustDelta<=0);
export function parsePrayerEvidenceReview(raw:unknown,owner:string,promiseId:string,original:PromiseHistoryRow):PrayerEvidenceReview|null{
 if(!raw||typeof raw!=='object'||!validReceiptDelta(original))return null;
 const r=raw as Record<string,unknown>;
 if(r.owner_id!==owner||r.promise_id!==promiseId||r.result_id!==original.id||r.result_date!==original.day||
  r.original_result!==original.result||r.original_trust_delta!==original.trustDelta||
  (r.observed_result!==null&&r.observed_result!=='kept'&&r.observed_result!=='broken')||typeof r.already_corrected!=='boolean')return null;
 const max=r.observed_result!==null&&r.observed_result!==original.result?-original.trustDelta:0;
 if(r.max_compensation!==max)return null;
 return {ownerId:owner,promiseId,resultId:original.id,day:original.day,originalResult:original.result,originalTrustDelta:original.trustDelta,
  observedResult:r.observed_result,alreadyCorrected:r.already_corrected,maxCompensation:max};
}
export function parsePrayerEvidenceCorrections(raw:unknown,owner:string,promiseId:string,rows:readonly PromiseHistoryRow[]):PrayerEvidenceCorrection[]|null{
 if(!Array.isArray(raw)||raw.length>rows.length)return null;
 const out:PrayerEvidenceCorrection[]=[],seen=new Set<string>();
 for(const x of raw){
  if(!x||typeof x!=='object')return null;
  const r=x as Record<string,unknown>,original=rows.find(row=>row.id===r.result_id);
  if(!original||!validReceiptDelta(original)||r.user_id!==owner||r.promise_id!==promiseId||typeof r.id!=='string'||!r.id||seen.has(original.id)||
   r.result_date!==original.day||r.original_result!==original.result||r.original_trust_delta!==original.trustDelta||
   (r.result!=='kept'&&r.result!=='broken')||r.result===original.result||
   typeof r.trust_delta!=='number'||!Number.isSafeInteger(r.trust_delta)||
   r.trust_delta<Math.min(-original.trustDelta,0)||r.trust_delta>Math.max(-original.trustDelta,0))return null;
  seen.add(original.id);out.push({id:r.id,resultId:original.id,day:original.day,originalResult:original.result,originalTrustDelta:original.trustDelta,result:r.result,trustDelta:r.trust_delta});
 }
 return out;
}
