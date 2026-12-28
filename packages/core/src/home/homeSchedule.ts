import {profileDayKey} from '../clock/profileDay';
import type {NamedStudyBlock} from '../planner/taskMove';

export type HomeSchedulePreview =
  | {kind:'unverified'|'empty'}
  | {kind:'active'|'upcoming';label:string;title?:string;clock?:string;overlaps:number};

/** Read-only snapshot of the current/next saved study or protected window.
 * This is not a work suggestion or a claim that other times are free.
 * Protected titles and private reminder details never surface on Home. */
export function homeSchedulePreview(
  study:readonly NamedStudyBlock[],personal:readonly NamedStudyBlock[],
  now:Date,zone:string,ready:boolean,
):HomeSchedulePreview{
  if(!ready||!Number.isFinite(now.getTime()))return {kind:'unverified'};
  let formatter:Intl.DateTimeFormat;
  try{formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});}catch{return {kind:'unverified'};}
  const day=profileDayKey(now,zone);if(!day)return {kind:'unverified'};
  const at=now.getTime();
  const items=[...study.map(block=>({block,study:true})),...personal.map(block=>({block,study:false}))].map(item=>({...item,start:Date.parse(item.block.starts_at),end:Date.parse(item.block.ends_at)}));
  if(items.some(item=>!Number.isFinite(item.start)||!Number.isFinite(item.end)||item.end<=item.start))return {kind:'unverified'};
  const valid=items.filter(item=>item.end>at).sort((a,b)=>a.start-b.start||a.end-b.end||a.block.id.localeCompare(b.block.id));
  const active=valid.filter(item=>item.start<=at);
  // Private reminder points still block a suggestion but are never displayed
  // with identifying labels or their times on the Home surface.
  const publicActive=active.filter(item=>item.study||item.block.domain!=='medication');
  const next=valid.find(item=>item.start>at&&profileDayKey(new Date(item.start),zone)===day&&(item.study||item.block.domain!=='medication'));
  const item=publicActive[0]??active[0]??next;
  if(!item)return {kind:'empty'};
  if(!item.study&&item.block.domain==='medication')return {kind:'active',label:'Private time',overlaps:0};
  const label=item.study?'Study':({food:'Meal',rest:'Rest',hydration:'Water',prayer:'Prayer break',personal:'Protected time'} as const)[item.block.domain as 'food'|'rest'|'hydration'|'prayer'|'personal']??'Protected time';
  const startDay=profileDayKey(new Date(item.start),zone),endDay=profileDayKey(new Date(item.end),zone);
  const clock=(startDay===day?formatter.format(item.start):'From yesterday')+' – '+formatter.format(item.end)+(endDay!==day?' (next day)':'');
  return {kind:active.length?'active':'upcoming',label,...(item.study?{title:item.block.title}:{}),clock,overlaps:Math.max(0,publicActive.length-1)};
}
