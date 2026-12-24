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

export type PromiseEvidenceKind='task_records'|'prayer_records'|'no_records'|'rule_changed'|'not_due'|'window_open'|'voluntary'|'not_available';
export type PromiseEvidenceRow={startDay:string;endDay:string;kind:PromiseEvidenceKind;observed:number|null;completed:number|null;unknown:number|null;target:number|null;expectedSlots:number|null};
export type PromiseRecentEvidence={mode:'daily'|'weekly'|'none';rows:PromiseEvidenceRow[]};
/** A separate account-scoped snapshot of currently readable source facts.
 * Absence, a lower count, or an unfinished window is not a historical result. */
export function parsePromiseRecentEvidence(raw:unknown,owner:string,promiseId:string,today:string,zone:string):PromiseRecentEvidence|null{
 if(!raw||typeof raw!=='object'||!owner||!promiseId||!validProjectDate(today)||!zone)return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==owner||v.promise_id!==promiseId||v.today!==today||v.zone!==zone||
   (v.mode!=='daily'&&v.mode!=='weekly'&&v.mode!=='none')||!Array.isArray(v.rows)||v.rows.length>(v.mode==='weekly'?4:v.mode==='daily'?14:0))return null;
 const kinds:PromiseEvidenceKind[]=['task_records','prayer_records','no_records','rule_changed','not_due','window_open','voluntary','not_available'];
 const rows:PromiseEvidenceRow[]=[];let previous:string|null=null;
 const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
 for(const item of v.rows){
  if(!item||typeof item!=='object')return null;
  const r=item as Record<string,unknown>,start=r.start_day,end=r.end_day;
  if(typeof start!=='string'||typeof end!=='string'||!validProjectDate(start)||!validProjectDate(end)||start>end||end>=today||
     (previous!==null&&end>=previous)||!kinds.includes(r.kind as PromiseEvidenceKind))return null;
  const span=(Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000;
  if(v.mode==='daily'?span!==0:span>6||new Date(end+'T00:00:00Z').getUTCDay()!==0)return null;
  const kind=r.kind as PromiseEvidenceKind,records=kind==='task_records'||kind==='prayer_records';
  if(records){
   if(!count(r.observed)||r.observed<1||!count(r.completed)||!count(r.unknown)||r.completed+r.unknown>r.observed||
      (r.target!==null&&(!count(r.target)||r.target<1||r.target>25))||
      (r.expected_slots!==null&&(!count(r.expected_slots)||r.expected_slots<1||r.expected_slots>7||v.mode!=='weekly'||kind!=='task_records'))||
      (kind==='prayer_records'&&(v.mode!=='daily'||r.expected_slots!==null||(r.target!==1&&r.target!==5)||r.observed>r.target)))return null;
  }else if(r.observed!==null||r.completed!==null||r.unknown!==null||r.target!==null||r.expected_slots!==null)return null;
  if(v.mode==='weekly'&&kind==='voluntary')return null;
  rows.push({startDay:start,endDay:end,kind,observed:r.observed as number|null,completed:r.completed as number|null,unknown:r.unknown as number|null,target:r.target as number|null,expectedSlots:r.expected_slots as number|null});previous=start;
 }
 return {mode:v.mode,rows};
}
