import {validProjectDate} from '../planner/projects';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {promiseRuleLabel,taskPromiseRule} from './reviewedPromise';
import type {PromiseCheckType,PromiseItem} from './promiseValidation';
import type {PromiseHistoryRow,PrayerEvidenceCorrection,VowCorrection} from './promiseHistory';

const kinds:PromiseCheckType[]=['task_linked','time_based','prayer_linked','streak','proof','app_usage','vow'];
export type PromiseProgressMatch={id:string;text:string;type:PromiseCheckType;status:PromiseItem['status'];startsAt:string;endsAt:string|null;rule:string|null;daily:boolean;weekly:boolean};
export function dailyPromiseHistory(kind:PromiseCheckType,params:unknown):boolean{
 if(kind==='vow'||kind==='prayer_linked')return true;
 if(kind!=='task_linked')return false;
 const rule=taskPromiseRule(params);
 const goal=params&&typeof params==='object'?(params as Record<string,unknown>).task_goal:undefined;
 if(goal!==undefined&&goal!==rule.task_goal)return false;
 return rule.task_goal==='all'||rule.task_goal==='count'||((rule.task_goal==='selected'||rule.task_goal==='deadline')&&rule.task_kind==='routine');
}
/** Exact authored wording, owned rows, no guessing which identical promise
 * (active or ended) the user intended. The cap is never silently truncated. */
export function parsePromiseProgressMatches(raw:unknown,owner:string,title:string):{rows:PromiseProgressMatch[];more:boolean}|null{
 if(!Array.isArray(raw)||!owner||!title||title.length>140||raw.length>9)return null;
 const seen=new Set<string>(),rows:PromiseProgressMatch[]=[];
 for(const value of raw){
  if(!value||typeof value!=='object')return null;
  const r=value as Record<string,unknown>;
  if(r.user_id!==owner||r.text!==title||typeof r.id!=='string'||!r.id||seen.has(r.id)||
    !kinds.includes(r.check_type as PromiseCheckType)||!['active','ended','kept','broken'].includes(String(r.status))||
    typeof r.starts_at!=='string'||!Number.isFinite(Date.parse(r.starts_at))||
    r.ends_at!==null&&(typeof r.ends_at!=='string'||!Number.isFinite(Date.parse(r.ends_at))||Date.parse(r.ends_at)<Date.parse(r.starts_at)))return null;
  const type=r.check_type as PromiseCheckType;
  seen.add(r.id);rows.push({id:r.id,text:title,type,status:r.status as PromiseItem['status'],startsAt:r.starts_at,endsAt:r.ends_at as string|null,
   rule:promiseRuleLabel(type,r.params)||null,daily:dailyPromiseHistory(type,r.params),weekly:type==='task_linked'&&taskPromiseRule(r.params).task_goal==='weekly'});
 }
 return {rows:rows.sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.id.localeCompare(b.id)).slice(0,8),more:rows.length>8};
}

export type PromiseDayState='kept'|'broken'|'corrected-kept'|'corrected-broken'|'no-record'|'before';
export type PromiseWeek={days:{day:string;state:PromiseDayState;original?:'kept'|'broken';recovered?:boolean}[];kept:number;broken:number;corrected:number;unknown:number;sevenKept:boolean};
/** Seven calendar dates, not seven arbitrary latest records. Today is only
 * the endpoint if a result has actually been saved; otherwise use yesterday.
 * Corrections remain distinct and missing dates do not imply failure. */
export function promiseWeek(rows:readonly PromiseHistoryRow[],vow:readonly VowCorrection[],prayer:readonly PrayerEvidenceCorrection[],today:string,zone:string,startsAt:string):PromiseWeek|null{
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||!Number.isFinite(Date.parse(startsAt)))return null;
 const starts=profileDayKey(new Date(startsAt),zone);
 if(!starts||starts>today||rows.some(row=>!validProjectDate(row.day)||row.day>today||row.day<starts)||
    new Set(rows.map(row=>row.day)).size!==rows.length||new Set(rows.map(row=>row.id)).size!==rows.length)return null;
 const correction=new Map<string,{result:'kept'|'broken'}>();
 for(const c of [...vow,...prayer]){
  const original=rows.find(row=>row.id===c.resultId);
  if(!original||original.day!==c.day||original.result!==c.originalResult||original.trustDelta!==c.originalTrustDelta||correction.has(c.resultId))return null;
  correction.set(c.resultId,c);
 }
 const end=Date.parse(today+'T00:00:00Z')-(rows.some(row=>row.day===today)?0:86400000);
 const days:PromiseWeek['days']=Array.from({length:7},(_,i)=>{
  const day=new Date(end-(6-i)*86400000).toISOString().slice(0,10),row=rows.find(r=>r.day===day);
  if(day<starts)return {day,state:'before'};
  if(!row)return {day,state:'no-record'};
  const changed=correction.get(row.id);
  return {day,state:changed?changed.result==='kept'?'corrected-kept':'corrected-broken':row.result,...(changed?{original:row.result}:{}),...(row.recovery?{recovered:true}:{})};
 });
 const kept=days.filter(d=>d.state==='kept').length,broken=days.filter(d=>d.state==='broken').length,corrected=days.filter(d=>d.state.startsWith('corrected')).length,unknown=days.filter(d=>d.state==='no-record').length;
 return {days,kept,broken,corrected,unknown,sevenKept:kept===7};
}
