import {APP_USAGE_POLICY} from './appUsageSession';

export type UsageReceiptScope={owner:string;sessionId:string;packageId:string;enabledAtMs:number};
export type PostedUsageReminder={episodeStartMs:number;stage:1|2;postedAtMs:number;breakResponsePostedAtMs:number|null};
export type UsageReceiptReview={checkedAtMs:number;records:PostedUsageReminder[]};
const integer=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);

/** Read-only receipt snapshot: a confirmed OS notification post is not proof
 * the user saw it, and a missing receipt is never a promise outcome. */
export function parseUsageReceiptReview(raw:unknown,scope:UsageReceiptScope,nowMs:number):UsageReceiptReview|null{
  if(!object(raw)||raw.owner!==scope.owner||raw.sessionId!==scope.sessionId||raw.packageId!==scope.packageId||
    raw.enabledAtMs!==scope.enabledAtMs||!integer(scope.enabledAtMs)||!integer(nowMs)||!integer(raw.checkedAtMs)||
    raw.checkedAtMs<scope.enabledAtMs||raw.checkedAtMs>nowMs||nowMs-raw.checkedAtMs>APP_USAGE_POLICY.maxObservationAgeMs||
    raw.checkedAtMs-scope.enabledAtMs>=APP_USAGE_POLICY.maxObservationWindowMs||
    !Array.isArray(raw.records)||raw.records.length>144)return null;
  const seen=new Set<string>();const records:PostedUsageReminder[]=[];
  for(const record of raw.records){
    if(!object(record)||!integer(record.episodeStartMs)||!integer(record.postedAtMs)||
      (record.stage!==1&&record.stage!==2)||record.episodeStartMs<scope.enabledAtMs||
      record.postedAtMs-record.episodeStartMs<(record.stage===1?APP_USAGE_POLICY.firstWarningMs:APP_USAGE_POLICY.secondWarningMs)||
      record.postedAtMs>raw.checkedAtMs)return null;
    const stopped=record.breakResponsePostedAtMs;
    if(stopped!==null&&(!integer(stopped)||stopped-record.postedAtMs<APP_USAGE_POLICY.resumeGraceMs||
      stopped>raw.checkedAtMs))return null;
    const key=record.episodeStartMs+':'+record.stage;
    if(seen.has(key))return null;seen.add(key);
    records.push({episodeStartMs:record.episodeStartMs,stage:record.stage,postedAtMs:record.postedAtMs,breakResponsePostedAtMs:stopped});
  }
  // Stage two must refer to the same verified episode with a first warning.
  for(const row of records)if(row.stage===2&&!records.some(first=>first.stage===1&&first.episodeStartMs===row.episodeStartMs&&
    row.postedAtMs-first.postedAtMs>=APP_USAGE_POLICY.stopResponseMs))return null;
  return {checkedAtMs:raw.checkedAtMs,records:records.sort((a,b)=>b.postedAtMs-a.postedAtMs||b.stage-a.stage)};
}
