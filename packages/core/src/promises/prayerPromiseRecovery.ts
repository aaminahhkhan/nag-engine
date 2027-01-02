import {validProjectDate} from '../planner/projects';
const names=['fajr','dhuhr','asr','maghrib','isha'] as const;
type Prayer=typeof names[number];
type Rule='all_prayers'|'marked'|'in_window';
export type PrayerPromiseDate={source_start:string;source_day:string;rule:Rule;target:number;completed:number};
export type PrayerPromiseMark={occurrence_id:string;prayer:Prayer;window_start:string;window_end:string;marked_at:string;within_window:boolean};
export type PrayerPromiseCandidate=PrayerPromiseDate&{kind:'prayer_period';owner_id:string;promise_id:string;review_day:string;zone:string;contract_start:string;contract_end:string|null;marks:PrayerPromiseMark[]};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const keys=(o:object,k:string[])=>Object.keys(o).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(o,x));
const date=(v:unknown):v is string=>typeof v==='string'&&validProjectDate(v);
const instant=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const dayShift=(d:string,n:number)=>new Date(Date.parse(d+'T00:00Z')+n*86400000).toISOString().slice(0,10);
function dateFields(v:Record<string,unknown>,today:string):PrayerPromiseDate|null{
 if(!date(today)||!date(v.source_day)||v.source_start!==v.source_day||v.source_day<dayShift(today,-30)||v.source_day>dayShift(today,-2))return null;
 if(v.rule!=='all_prayers'&&v.rule!=='marked'&&v.rule!=='in_window')return null;
 const target=v.rule==='all_prayers'?5:1;
 if(v.target!==target||v.completed!==target)return null;
 return {source_start:v.source_day,source_day:v.source_day,rule:v.rule,target,completed:target};
}
export function parsePrayerPromiseList(raw:unknown,owner:string,promiseId:string,today:string,zone:string):PrayerPromiseDate[]|null{
 if(!raw||typeof raw!=='object'||!uuid(owner)||!uuid(promiseId))return null;
 const r=raw as Record<string,unknown>;
 if(!keys(r,['owner_id','promise_id','today','zone','dates'])||r.owner_id!==owner||r.promise_id!==promiseId||r.today!==today||r.zone!==zone||!Array.isArray(r.dates)||r.dates.length>29)return null;
 const out:PrayerPromiseDate[]=[];let prev=today;
 for(const x of r.dates){
  if(!x||typeof x!=='object'||!keys(x,['source_start','source_day','rule','target','completed']))return null;
  const d=dateFields(x,today);if(!d||d.source_day>=prev)return null;out.push(d);prev=d.source_day;
 }
 return out;
}
export function parsePrayerPromiseCandidate(raw:unknown,owner:string,promiseId:string,today:string,zone:string):PrayerPromiseCandidate|null{
 if(!raw||typeof raw!=='object'||!uuid(owner)||!uuid(promiseId))return null;
 const v=raw as Record<string,unknown>;
 if(!keys(v,['kind','owner_id','promise_id','review_day','zone','source_start','source_day','rule','target','completed','contract_start','contract_end','marks'])||
  v.kind!=='prayer_period'||v.owner_id!==owner||v.promise_id!==promiseId||v.review_day!==today||v.zone!==zone||
  !instant(v.contract_start)||(v.contract_end!==null&&!instant(v.contract_end))||!Array.isArray(v.marks))return null;
 const fields=dateFields(v,today);if(!fields||v.marks.length!==fields.target)return null;
 let fmt:Intl.DateTimeFormat;try{fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});}catch{return null;}
 const local=(time:string)=>{const p=fmt.formatToParts(new Date(time)),get=(k:string)=>p.find(x=>x.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day');};
 const begins=Date.parse(v.contract_start),ends=v.contract_end===null?Infinity:Date.parse(v.contract_end);
 if(ends<begins)return null;
 const marks:PrayerPromiseMark[]=[],ids=new Set<string>();let previousEnd=-Infinity;
 for(let i=0;i<v.marks.length;i++){
  const m=v.marks[i];if(!m||typeof m!=='object'||!keys(m,['occurrence_id','prayer','window_start','window_end','marked_at','within_window'])||
   !uuid(m.occurrence_id)||ids.has(m.occurrence_id)||!names.includes(m.prayer)||fields.rule==='all_prayers'&&m.prayer!==names[i]||
   !instant(m.window_start)||!instant(m.window_end)||!instant(m.marked_at)||typeof m.within_window!=='boolean')return null;
  const start=Date.parse(m.window_start),end=Date.parse(m.window_end),mark=Date.parse(m.marked_at);
  if(local(m.window_start)!==fields.source_day||local(m.window_end)>dayShift(fields.source_day,1)||local(m.marked_at)>today||
   end<=start||start<begins||start<previousEnd||end>ends||mark<start||mark>ends||m.within_window!==(mark<=end)||fields.rule==='in_window'&&!m.within_window)return null;
  ids.add(m.occurrence_id);previousEnd=end;marks.push({occurrence_id:m.occurrence_id,prayer:m.prayer,window_start:m.window_start,window_end:m.window_end,marked_at:m.marked_at,within_window:m.within_window});
 }
 return {kind:'prayer_period',owner_id:owner,promise_id:promiseId,review_day:today,zone,...fields,contract_start:v.contract_start,contract_end:v.contract_end as string|null,marks};
}
export function parsePrayerPromiseReview(raw:unknown,owner:string,promiseId:string,today:string,zone:string,selected:PrayerPromiseDate):{candidate:PrayerPromiseCandidate|null}|null{
 if(!raw||typeof raw!=='object')return null;const r=raw as Record<string,unknown>;
 if(!keys(r,['owner_id','promise_id','today','zone','source_day','candidate'])||r.owner_id!==owner||r.promise_id!==promiseId||r.today!==today||r.zone!==zone||r.source_day!==selected.source_day)return null;
 if(r.candidate===null)return {candidate:null};
 const candidate=parsePrayerPromiseCandidate(r.candidate,owner,promiseId,today,zone);
 return candidate&&candidate.source_day===selected.source_day&&candidate.rule===selected.rule&&candidate.target===selected.target?{candidate}:null;
}
export function parsePrayerPromiseReceipt(raw:unknown,requestId:string,expected:PrayerPromiseCandidate):'saved'|'changed'|null{
 if(!raw||typeof raw!=='object'||!uuid(requestId))return null;const r=raw as Record<string,unknown>;
 if(r.owner_id!==expected.owner_id||r.promise_id!==expected.promise_id||r.request_id!==requestId)return null;
 if(r.outcome==='changed')return 'changed';
 if(r.outcome!=='saved'||!r.result||typeof r.result!=='object')return null;
 const row=r.result as Record<string,unknown>;
 if(row.user_id!==expected.owner_id||row.promise_id!==expected.promise_id||row.id!==requestId||row.result_date!==expected.source_day||row.result!=='kept'||row.trust_delta!==0)return null;
 const evidence=parsePrayerPromiseCandidate(row.recovery_evidence,expected.owner_id,expected.promise_id,expected.review_day,expected.zone);
 return evidence&&JSON.stringify(evidence)===JSON.stringify(expected)?'saved':null;
}
