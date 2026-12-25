import {parsePrayerPromiseCandidate,type PrayerPromiseCandidate} from './prayerPromiseRecovery';
import {parseRepeatingPromiseCandidate,type RepeatingPromiseCandidate} from './repeatingPromiseRecovery';
import {validProjectDate} from '../planner/projects';
export type PromiseHistoryRow={id:string;day:string;result:'kept'|'broken';trustDelta:number;recovery?:HistoricalPromiseCandidate|RepeatingPromiseCandidate|PrayerPromiseCandidate};
export type PromiseHistory={rows:PromiseHistoryRow[];more:boolean};
/** The stored result is a historical receipt, not a recomputation from today's
 * checklist. The saved trust delta may be zero because of ceilings/caps. */
export function parsePromiseHistory(rows:unknown,owner:string,promiseId:string,options:{before?:string;pageSize?:number}={}):PromiseHistory|null{
 const size=options.pageSize??30,before=options.before;
 if(!owner||!promiseId||!Number.isInteger(size)||size<1||size>30||before!==undefined&&!validProjectDate(before)||!Array.isArray(rows)||rows.length>size+1)return null;
 const out:PromiseHistoryRow[]=[],ids=new Set<string>();let prior:string|null=before??null;
 for(const entry of rows){
  if(!entry||typeof entry!=='object')return null;
  const r=entry as Record<string,unknown>;
  if(r.user_id!==owner||r.promise_id!==promiseId||typeof r.id!=='string'||!r.id||ids.has(r.id)||
    typeof r.result_date!=='string'||!validProjectDate(r.result_date)||
    prior!==null&&r.result_date>=prior||(r.result!=='kept'&&r.result!=='broken')||typeof r.trust_delta!=='number'||!Number.isSafeInteger(r.trust_delta))return null;
  let recovery:HistoricalPromiseCandidate|RepeatingPromiseCandidate|PrayerPromiseCandidate|undefined;
  if(r.recovery_evidence!==null&&r.recovery_evidence!==undefined){
   const e=r.recovery_evidence as Record<string,unknown>;
   if(!e||typeof e!=='object')return null;
   const reviewDay=typeof e.review_day==='string'?e.review_day:'',zone=typeof e.zone==='string'?e.zone:'';
   const parsed=e.kind==='prayer_period'?parsePrayerPromiseCandidate(e,owner,promiseId,reviewDay,zone):e.kind==='repeating_task'?parseRepeatingPromiseCandidate(e,owner,promiseId,reviewDay,zone):parseHistoricalPromiseCandidate(e,owner,promiseId,reviewDay,zone);
   if(!parsed||parsed.source_day!==r.result_date||r.result!=='kept'||r.trust_delta!==0)return null;
   recovery=parsed;
  }
  ids.add(r.id);prior=r.result_date;out.push({id:r.id,day:r.result_date,result:r.result,trustDelta:r.trust_delta,...(recovery?{recovery}:{})});
 }
 return {rows:out.slice(0,size),more:out.length>size};
}

/** A correction preserves the original saved receipt and can never award Trust. */
export type VowCorrection={id:string;resultId:string;day:string;result:'kept'|'broken';trustDelta:number;originalResult:'kept'|'broken';originalTrustDelta:number;personalReviewDay?:string};
export function parseVowCorrection(raw:unknown,owner:string,promiseId:string):VowCorrection|null{
 if(!raw||typeof raw!=='object'||!owner||!promiseId)return null;
 const r=raw as Record<string,unknown>;
 if(r.user_id!==owner||r.promise_id!==promiseId||typeof r.id!=='string'||!r.id||typeof r.result_id!=='string'||!r.result_id||
    typeof r.result_date!=='string'||!validProjectDate(r.result_date)||(r.result!=='kept'&&r.result!=='broken')||
    (r.original_result!=='kept'&&r.original_result!=='broken')||r.result===r.original_result||
    (r.original_trust_delta!==0&&r.original_trust_delta!==1)||(r.original_result==='broken'&&r.original_trust_delta!==0)||(r.trust_delta!==0&&r.trust_delta!==-1)||
    (r.trust_delta===-1&&(r.original_result!=='kept'||r.original_trust_delta!==1)))return null;
 const personal=r.personal_review_day;
 if(personal!==undefined&&personal!==null&&(typeof personal!=='string'||!eligibleOlderVowDay(r.result_date,personal)||r.trust_delta!==0))return null;
 return {id:r.id,resultId:r.result_id,day:r.result_date,result:r.result,trustDelta:r.trust_delta,originalResult:r.original_result,originalTrustDelta:r.original_trust_delta,...(typeof personal==='string'?{personalReviewDay:personal}:{})};
}
/** Older personal corrections are bounded to 30 prior profile days and
 * do not change the original game result or any reward. */
export function eligibleOlderVowDay(source:string,today:string):boolean{
 if(!validProjectDate(source)||!validProjectDate(today))return false;
 const difference=(Date.parse(today+'T00:00Z')-Date.parse(source+'T00:00Z'))/86400000;
 return Number.isInteger(difference)&&difference>=1&&difference<=30;
}
export function parseOlderVowCorrectionReceipt(raw:unknown,owner:string,promiseId:string,original:PromiseHistoryRow,requestId:string,today:string,zone:string):VowCorrection|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>;
 const c=parseVowCorrection(r,owner,promiseId);
 if(!c||c.id!==requestId||c.resultId!==original.id||c.day!==original.day||c.originalResult!==original.result||
  c.originalTrustDelta!==original.trustDelta||c.personalReviewDay!==today||r.review_zone!==zone||c.trustDelta!==0)return null;
 return c;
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

export type HistoricalPromiseCandidate={owner_id:string;promise_id:string;review_day:string;zone:string;task_id:string;occurrence_id:string;source_day:string;completed_at:string;task_title:string;rule:'selected'|'deadline'};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function parseHistoricalPromiseCandidate(value:unknown,owner:string,promiseId:string,day:string,zone:string):HistoricalPromiseCandidate|null{
 if(!value||typeof value!=='object'||!uuid(owner)||!uuid(promiseId)||!validProjectDate(day)||!zone)return null;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==10||v.owner_id!==owner||v.promise_id!==promiseId||v.review_day!==day||v.zone!==zone||
    !uuid(v.task_id)||!uuid(v.occurrence_id)||typeof v.source_day!=='string'||!validProjectDate(v.source_day)||
    typeof v.completed_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v.completed_at)||
    !Number.isFinite(Date.parse(v.completed_at))||typeof v.task_title!=='string'||!v.task_title.trim()||v.task_title.length>200||
    (v.rule!=='selected'&&v.rule!=='deadline'))return null;
 const older=(Date.parse(day+'T00:00:00Z')-Date.parse(v.source_day+'T00:00:00Z'))/86400000;
 if(older<2||older>30)return null;
 try{const shown=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v.completed_at));
  const part=(type:string)=>shown.find(p=>p.type===type)?.value;
  if(part('year')+'-'+part('month')+'-'+part('day')!==v.source_day)return null;
 }catch{return null;}
 return {owner_id:owner,promise_id:promiseId,review_day:day,zone,task_id:v.task_id,occurrence_id:v.occurrence_id,source_day:v.source_day,completed_at:v.completed_at,task_title:v.task_title,rule:v.rule};
}
export function parseHistoricalPromiseReview(raw:unknown,owner:string,promiseId:string,day:string,zone:string):{candidate:HistoricalPromiseCandidate|null}|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==owner||v.promise_id!==promiseId||v.today!==day||v.zone!==zone)return null;
 if(v.candidate===null)return {candidate:null};
 const candidate=parseHistoricalPromiseCandidate(v.candidate,owner,promiseId,day,zone);
 return candidate?{candidate}:null;
}
export function parseHistoricalPromiseReceipt(raw:unknown,requestId:string,expected:HistoricalPromiseCandidate):'saved'|'changed'|null{
 if(!raw||typeof raw!=='object'||!uuid(requestId))return null;
 const v=raw as Record<string,unknown>;
 if(v.owner_id!==expected.owner_id||v.promise_id!==expected.promise_id||v.request_id!==requestId)return null;
 if(v.outcome==='changed')return 'changed';
 if(v.outcome!=='saved'||!v.result||typeof v.result!=='object')return null;
 const parsed=parsePromiseHistory([v.result],expected.owner_id,expected.promise_id);
 const row=parsed?.rows[0];
 return row&&row.id===requestId&&row.day===expected.source_day&&row.result==='kept'&&row.trustDelta===0&&row.recovery&&JSON.stringify(row.recovery)===JSON.stringify(expected)?'saved':null;
}
