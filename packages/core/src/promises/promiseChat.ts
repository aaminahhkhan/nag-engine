import {validatePromiseInput,type PromiseCheckType} from './promiseValidation';
import {promiseRuleLabel} from './reviewedPromise';
export type PromiseChatIntent={kind:'recap'}|{kind:'history'}|{kind:'progress';title:string}|{kind:'draft';text:string}|{kind:'clarify'};
export function promiseChatIntent(message:string):PromiseChatIntent|null{
 const text=message.trim().replace(/’/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 if(/^(?:what (?:did i promise|have i promised|are my promises|are my active promises)|what(?:'s| is) (?:my promise|my vow)|(?:show|list|review) (?:my )?(?:active )?(?:promises|vows))$/i.test(text))return {kind:'recap'};
 if(/^(?:open (?:my |the )?(?:promises|vows)|(?:show|review|open) (?:my |the )?(?:promise|vow) history|what were my past promises)$/i.test(text))return {kind:'history'};
 // Explicit named read only. Preserve exact title capitalization/punctuation
 // inside quotes; do not infer a promise from a general conversation.
 const progress=/^(?:show (?:my )?promise progress|review (?:my )?promise progress|show (?:my )?promise results)\s*:\s*(.+)$/i.exec(message.trim())??
  /^how is my promise\s+["“](.+?)["”]\s+going[.?!]?$/i.exec(message.trim());
 if(progress){
  const title=progress[1].trim().replace(/^["“]([\s\S]+)["”]$/,'$1').trim();
  return title&&title.length<=140&&!/[\r\n]/.test(title)?{kind:'progress',title}:{kind:'clarify'};
 }
 if(/^(?:show (?:my )?promise progress|review (?:my )?promise progress|show (?:my )?promise results)\s*:?\s*$/i.test(text))return {kind:'clarify'};
 const draft=/^(?:(?:make|create|add) (?:a )?(?:promise|vow)\s*:\s*|i (?:promise|vow) to\s+)(.+)$/i.exec(text);
 if(!draft)return null;
 const candidate=draft[1].trim();
 return validatePromiseInput(candidate).valid?{kind:'draft',text:candidate}:{kind:'clarify'};
}
const kinds:PromiseCheckType[]=['task_linked','time_based','prayer_linked','streak','proof','app_usage','vow'];
export type PromiseRecapRow={id:string;text:string;type:PromiseCheckType;rule:string|null;startsAt:string;endsAt:string|null};
export function parsePromiseRecap(raw:unknown,owner:string):{rows:PromiseRecapRow[];more:boolean}|null{
 if(!Array.isArray(raw)||!owner||raw.length>51)return null;
 const seen=new Set<string>(),rows:PromiseRecapRow[]=[];
 for(const r of raw){
  if(!r||typeof r!=='object'||r.user_id!==owner||r.status!=='active'||typeof r.id!=='string'||!r.id||seen.has(r.id)||
   typeof r.text!=='string'||!r.text.trim()||r.text.length>140||!kinds.includes(r.check_type)||
   typeof r.starts_at!=='string'||!Number.isFinite(Date.parse(r.starts_at))||
   r.ends_at!==null&&(typeof r.ends_at!=='string'||!Number.isFinite(Date.parse(r.ends_at))))return null;
  seen.add(r.id);rows.push({id:r.id,text:r.text,type:r.check_type,rule:promiseRuleLabel(r.check_type,r.params)||null,startsAt:r.starts_at,endsAt:r.ends_at});
 }
 return {rows:rows.slice(0,50),more:rows.length>50};
}
