import {profileDayKey,readAgendaPages,readAgendaTaskMetadata,todayListSignature,type HomeTaskItem,type TodayListReference} from '@foundation/core';
import {supabase} from './supabase';
type Occ={id:string;user_id:string;task_id:string;occurrence_date:string;status:HomeTaskItem['status'];scheduled_at?:string|null;completed_at?:string|null;planned_clock?:string|null;clock_override?:boolean;offline_revision?:string;xp_awarded:number;coins_awarded:number};
type Def={id:string;user_id:string;archived_at?:string|null;title:string;kind:'routine'|'one_off';effort:number;important:boolean;schedule_time?:string|null;duration_min?:number|null;offline_revision?:string};
export async function verifyTodayListReference(ref:TodayListReference,current:()=>boolean,signal:AbortSignal):Promise<boolean>{
 const client=supabase;
 const valid=()=>current()&&!signal.aborted&&profileDayKey(new Date(),ref.zone)===ref.day;
 if(!client||!valid())return false;
 const profileCurrent=async()=>{
  const auth=await client.auth.getSession();
  if(!valid()||auth.error||auth.data.session?.user.id!==ref.owner)return false;
  const profile=await client.from('profiles').select('user_id,timezone').eq('user_id',ref.owner).abortSignal(signal).single();
  return valid()&&!profile.error&&profile.data?.user_id===ref.owner&&profile.data?.timezone===ref.zone;
 };
 const snapshot=async()=>{
  let exactCount:number|null=null;
  const occ=await readAgendaPages<Occ>(ref.owner,valid,async(after,limit)=>{
   const query=client.from('task_occurrences').select('id,user_id,task_id,occurrence_date,status,scheduled_at,completed_at,planned_clock,clock_override,offline_revision,xp_awarded,coins_awarded',after===null?{count:'exact'}:undefined).eq('user_id',ref.owner).eq('occurrence_date',ref.day);
   const result=await (after===null?query:query.gt('id',after)).order('id',{ascending:true}).limit(limit).abortSignal(signal);
   if(after===null)exactCount=result.count;
   return result;
  });
  if(!valid()||occ.error||exactCount===null||occ.data.length!==exactCount||occ.data.some(o=>o.user_id!==ref.owner||o.occurrence_date!==ref.day)||new Set(occ.data.map(o=>o.task_id)).size!==occ.data.length)return null;
  const defs=await readAgendaTaskMetadata<Def>(occ.data.map(o=>o.task_id),ref.owner,valid,async ids=>{
   const result=await client.from('tasks').select('id,user_id,archived_at,title,kind,effort,important,schedule_time,duration_min,offline_revision').eq('user_id',ref.owner).in('id',ids).abortSignal(signal);
   if(result.data?.some(d=>d.user_id!==ref.owner||!ids.includes(d.id)))return {data:null,error:{message:'Unverified task definition'}};
   return result;
  });
  if(!valid()||defs.error||defs.data.some(d=>d.user_id!==ref.owner||d.archived_at===undefined))return null;
  const byId=new Map(defs.data.map(d=>[d.id,d]));
  const merged:HomeTaskItem[]=occ.data.flatMap(o=>{
   const d=byId.get(o.task_id);
   return !d||d.archived_at!==null?[]:[{id:o.id,task_id:o.task_id,occurrence_date:o.occurrence_date,status:o.status,title:d.title,kind:d.kind,effort:d.effort,important:d.important,duration_min:d.duration_min,schedule_time:o.planned_clock===undefined?d.schedule_time:o.planned_clock,scheduled_at:o.scheduled_at,completed_at:o.completed_at,clock_override:o.clock_override,taskRevision:d.offline_revision,occurrenceRevision:o.offline_revision,xp_awarded:o.xp_awarded,coins_awarded:o.coins_awarded}];
  });
  return todayListSignature(merged,ref.day,new Date());
 };
 try{
  if(!await profileCurrent())return false;
  const first=await snapshot();
  if(first===null||first!==ref.signature||!valid())return false;
  const second=await snapshot();
  return second===first&&await profileCurrent()&&valid();
 }catch{return false;}
}
