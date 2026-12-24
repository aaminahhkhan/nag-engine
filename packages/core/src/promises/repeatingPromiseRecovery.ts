import {validProjectDate} from '../planner/projects';
import {normalizeRoutineDays} from '../planner/routineDays';
export type RepeatingPromiseRule='all'|'count'|'selected'|'deadline'|'weekly';
export type RepeatingPromiseDate={source_start:string;source_day:string;rule:RepeatingPromiseRule;target:number;completed:number};
export type RepeatingPromiseCompletion={occurrence_id:string;task_id:string;task_title:string;day:string;completed_at:string};
export type RepeatingPromiseClosure={day:string;total:number;done:number;closed_at:string};
export type RepeatingPromiseCandidate=RepeatingPromiseDate&{
 kind:'repeating_task';owner_id:string;promise_id:string;review_day:string;zone:string;contract_start:string;contract_end:string|null;
 rule_details:{task_id:string;task_title:string;days:number[];routine_start:string;deadline_clock:string|null;weekly_start:string|null}|null;
 closures:RepeatingPromiseClosure[];completions:RepeatingPromiseCompletion[]
};
const rules:RepeatingPromiseRule[]=['all','count','selected','deadline','weekly'];
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const keys=(o:object,k:string[])=>Object.keys(o).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(o,x));
const date=(v:unknown):v is string=>typeof v==='string'&&validProjectDate(v);
const instant=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const count=(v:unknown,min=0,max=100):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const title=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const daysBetween=(a:string,b:string)=>(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000;
const weekday=(day:string)=>new Date(day+'T00:00:00Z').getUTCDay()||7;
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function dateFields(v:Record<string,unknown>,today:string):RepeatingPromiseDate|null{
 if(!date(v.source_start)||!date(v.source_day)||!rules.includes(v.rule as RepeatingPromiseRule)||!count(v.target,1)||!count(v.completed,v.target))return null;
 const age=daysBetween(today,v.source_day),span=daysBetween(v.source_day,v.source_start),rule=v.rule as RepeatingPromiseRule;
 if(age<2||age>30||span<0||span>(rule==='weekly'?6:0))return null;
 if(rule==='weekly'){
  const latest=shift(today,-1),sunday=shift(latest,-(weekday(latest)%7));
  if(weekday(v.source_day)!==7||v.source_day>=sunday||v.target>7||v.completed>7)return null;
 }else if(rule==='selected'||rule==='deadline'){if(v.target!==1||v.completed!==1)return null;}
 else if(rule==='count'&&v.target>25||rule==='all'&&v.target!==v.completed)return null;
 return {source_start:v.source_start,source_day:v.source_day,rule,target:v.target,completed:v.completed};
}
export function parseRepeatingPromiseList(raw:unknown,owner:string,promiseId:string,today:string,zone:string):RepeatingPromiseDate[]|null{
 if(!raw||typeof raw!=='object'||!uuid(owner)||!uuid(promiseId)||!date(today)||!zone)return null;
 const r=raw as Record<string,unknown>;
 if(!keys(r,['owner_id','promise_id','today','zone','dates'])||r.owner_id!==owner||r.promise_id!==promiseId||r.today!==today||r.zone!==zone||!Array.isArray(r.dates)||r.dates.length>29)return null;
 const out:RepeatingPromiseDate[]=[];let prev=today;
 for(const x of r.dates){
  if(!x||typeof x!=='object'||!keys(x,['source_start','source_day','rule','target','completed']))return null;
  const d=dateFields(x,today);if(!d||d.source_day>=prev)return null;out.push(d);prev=d.source_day;
 }
 return out;
}
export function parseRepeatingPromiseCandidate(raw:unknown,owner:string,promiseId:string,today:string,zone:string):RepeatingPromiseCandidate|null{
 if(!raw||typeof raw!=='object'||!uuid(owner)||!uuid(promiseId)||!date(today)||!zone)return null;
 const v=raw as Record<string,unknown>;
 if(!keys(v,['kind','owner_id','promise_id','review_day','zone','source_start','source_day','rule','target','completed','contract_start','contract_end','rule_details','closures','completions'])||
  v.kind!=='repeating_task'||v.owner_id!==owner||v.promise_id!==promiseId||v.review_day!==today||v.zone!==zone||
  !instant(v.contract_start)||(v.contract_end!==null&&!instant(v.contract_end))||!Array.isArray(v.closures)||!Array.isArray(v.completions))return null;
 const fields=dateFields(v,today);if(!fields||fields.completed!==v.completions.length)return null;
 let fmt:Intl.DateTimeFormat;try{fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});}catch{return null;}
 const local=(time:string)=>{const parts=fmt.formatToParts(new Date(time)),p=(k:string)=>parts.find(x=>x.type===k)?.value;return p('year')+'-'+p('month')+'-'+p('day');};
 const begins=Date.parse(v.contract_start),ends=v.contract_end===null?Infinity:Date.parse(v.contract_end);
 if(local(v.contract_start)>fields.source_start||v.contract_end!==null&&(ends<begins||local(v.contract_end)<=fields.source_day))return null;
 let details:RepeatingPromiseCandidate['rule_details']=null;
 if(['selected','deadline','weekly'].includes(fields.rule)){
  const a=v.rule_details;if(!a||typeof a!=='object')return null;
  const d=a as Record<string,unknown>,days=Array.isArray(d.days)?normalizeRoutineDays(d.days):null;
  if(!keys(d,['task_id','task_title','days','routine_start','deadline_clock','weekly_start'])||!uuid(d.task_id)||!title(d.task_title)||!days||JSON.stringify(days)!==JSON.stringify(d.days)||!date(d.routine_start)||
   (fields.rule==='deadline'?(typeof d.deadline_clock!=='string'||!/^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/.test(d.deadline_clock)):d.deadline_clock!==null)||
   (fields.rule==='weekly'?(!date(d.weekly_start)||d.weekly_start>fields.source_start):d.weekly_start!==null))return null;
  details={task_id:d.task_id,task_title:d.task_title,days,routine_start:d.routine_start,deadline_clock:d.deadline_clock as string|null,weekly_start:d.weekly_start as string|null};
 }else if(v.rule_details!==null)return null;
 const expected=Array.from({length:daysBetween(fields.source_day,fields.source_start)+1},(_,i)=>shift(fields.source_start,i)).filter(d=>fields.rule!=='weekly'||details!.days.includes(weekday(d)));
 if(expected.length!==v.closures.length||!expected.length||fields.rule==='weekly'&&expected.length<fields.target)return null;
 if(details&&(expected.some(d=>d<details!.routine_start||!details!.days.includes(weekday(d)))))return null;
 const closures:RepeatingPromiseClosure[]=[];
 for(let i=0;i<expected.length;i++){
  const row=v.closures[i];if(!row||typeof row!=='object'||!keys(row,['day','total','done','closed_at']))return null;
  if(row.day!==expected[i]||!count(row.total,1)||!count(row.done,0,row.total)||!instant(row.closed_at)||local(row.closed_at)<=row.day||local(row.closed_at)>today)return null;
  closures.push({day:row.day,total:row.total,done:row.done,closed_at:row.closed_at});
 }
 const completions:RepeatingPromiseCompletion[]=[],ids=new Set<string>(),taskDays=new Set<string>();let prior='';
 for(const item of v.completions){
  if(!item||typeof item!=='object'||!keys(item,['occurrence_id','task_id','task_title','day','completed_at'])||!uuid(item.occurrence_id)||ids.has(item.occurrence_id)||!uuid(item.task_id)||!title(item.task_title)||
   !date(item.day)||item.day<prior||!instant(item.completed_at)||Date.parse(item.completed_at)<begins||Date.parse(item.completed_at)>ends||local(item.completed_at)!==item.day)return null;
  const c=closures.find(x=>x.day===item.day),pair=item.task_id+':'+item.day;
  if(!c||Date.parse(item.completed_at)>Date.parse(c.closed_at)||taskDays.has(pair)||details&&item.task_id!==details.task_id)return null;
  if(details?.deadline_clock){
   const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(item.completed_at));
   if(clock>details.deadline_clock+':00'||clock===details.deadline_clock+':00'&&new Date(item.completed_at).getUTCMilliseconds()!==0)return null;
  }
  ids.add(item.occurrence_id);taskDays.add(pair);prior=item.day;
  completions.push({occurrence_id:item.occurrence_id,task_id:item.task_id,task_title:item.task_title,day:item.day,completed_at:item.completed_at});
 }
 if(closures.some(c=>completions.filter(m=>m.day===c.day).length>c.done))return null;
 if(fields.rule==='all'&&(closures[0].total!==fields.target||closures[0].done!==fields.target))return null;
 return {kind:'repeating_task',owner_id:owner,promise_id:promiseId,review_day:today,zone,...fields,contract_start:v.contract_start,contract_end:v.contract_end as string|null,rule_details:details,closures,completions};
}
export function parseRepeatingPromiseReview(raw:unknown,owner:string,promiseId:string,today:string,zone:string,selected:RepeatingPromiseDate):{candidate:RepeatingPromiseCandidate|null}|null{
 if(!raw||typeof raw!=='object')return null;const r=raw as Record<string,unknown>;
 if(!keys(r,['owner_id','promise_id','today','zone','source_day','candidate'])||r.owner_id!==owner||r.promise_id!==promiseId||r.today!==today||r.zone!==zone||r.source_day!==selected.source_day)return null;
 if(r.candidate===null)return {candidate:null};
 const candidate=parseRepeatingPromiseCandidate(r.candidate,owner,promiseId,today,zone);
 return candidate&&candidate.source_day===selected.source_day&&candidate.source_start===selected.source_start&&candidate.rule===selected.rule&&candidate.target===selected.target&&candidate.completed===selected.completed?{candidate}:null;
}
export function parseRepeatingPromiseReceipt(raw:unknown,requestId:string,expected:RepeatingPromiseCandidate):'saved'|'changed'|null{
 if(!raw||typeof raw!=='object'||!uuid(requestId))return null;const r=raw as Record<string,unknown>;
 if(r.owner_id!==expected.owner_id||r.promise_id!==expected.promise_id||r.request_id!==requestId)return null;
 if(r.outcome==='changed')return 'changed';
 if(r.outcome!=='saved'||!r.result||typeof r.result!=='object')return null;
 const row=r.result as Record<string,unknown>;
 if(row.user_id!==expected.owner_id||row.promise_id!==expected.promise_id||row.id!==requestId||row.result_date!==expected.source_day||row.result!=='kept'||row.trust_delta!==0)return null;
 const evidence=parseRepeatingPromiseCandidate(row.recovery_evidence,expected.owner_id,expected.promise_id,expected.review_day,expected.zone);
 return evidence&&JSON.stringify(evidence)===JSON.stringify(expected)?'saved':null;
}
