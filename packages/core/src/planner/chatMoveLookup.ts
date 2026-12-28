import {validReminderTime} from '../notifications/studyReminders';
import {resolveChatTaskDay} from './chatTimeWords';
import {validOneOffEditSource,type OneOffEditSource} from './reviewedOneOffEdit';
import type {ChatTaskMoveRequest} from './taskMove';
export type ChatMoveLookup={outcome:'review'|'too_many';sources:OneOffEditSource[]};
export type ChatMoveDestination={day?:string;time?:string};
export type ChatMoveSeed={owner:string;today:string;zone:string;source:OneOffEditSource;destination:ChatMoveDestination;archive?:true;proposedDetails?:{clearClock?:true;title?:string;minutes?:number|null;effort?:number;important?:boolean}};
export const exactMoveTitle=(title:string)=>title.trim().replace(/\s+/g,' ').toLowerCase();

export function resolveChatMoveDestination(request:ChatTaskMoveRequest,today:string):ChatMoveDestination|null{
 const value=request.day?.toLowerCase();
 const day=value?resolveChatTaskDay(value==='today'||value==='tomorrow'?value:'on '+value,today):undefined;
 if(value&&!day||request.time!==undefined&&!validReminderTime(request.time))return null;
 return {...(day?{day}:{}),...(request.time?{time:request.time}:{})};
}
/** Strict and completely bounded result. A partial result cannot safely
 * establish that a task is unique; fail closed on malformed peer data. */
export function parseChatMoveLookup(value:unknown,owner:string,today:string,zone:string,title:string):ChatMoveLookup|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.today!==today||r.zone!==zone||r.title!==title||!Array.isArray(r.sources)||r.sources.length>12||
    (r.outcome!=='review'&&r.outcome!=='too_many')||r.outcome==='too_many'&&r.sources.length!==0)return null;
 const seen=new Set<string>();let previous='';
 for(const source of r.sources){
  if(!validOneOffEditSource(source,today)||exactMoveTitle(source.title)!==exactMoveTitle(title)||seen.has(source.id))return null;
  const order=source.day+'/'+source.id;if(order<=previous)return null;
  seen.add(source.id);previous=order;
 }
 return {outcome:r.outcome,sources:r.sources};
}
/** Source fields are exact, not title-only or ID-only. A changed schedule,
 * priority or title must be reviewed again, never silently prefilled. */
export function sameChatMoveSource(a:OneOffEditSource,b:OneOffEditSource):boolean{
 return (Object.keys(a) as (keyof OneOffEditSource)[]).every(key=>a[key]===b[key]);
}
