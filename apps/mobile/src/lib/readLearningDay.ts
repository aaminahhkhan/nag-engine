import {parseLearningDayCheck,profileDayKey,type LearningDayCheck} from '@foundation/core';
import {supabase} from './supabase';

/** A bounded, owner/zone/day exact read. Only the proposed task title is sent:
 * no private project, learning path, prerequisite or progress data. */
export async function readLearningDay(owner:string,today:string,zone:string,day:string,title:string,guard:()=>boolean):Promise<LearningDayCheck|null>{
 if(!supabase||!guard()||profileDayKey(new Date(),zone)!==today)return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  const auth=await supabase.auth.getSession();
  if(!guard()||controller.signal.aborted||auth.error||auth.data.session?.user.id!==owner)return null;
  const r=await supabase.rpc('check_learning_task_day',{expected_owner:owner,expected_zone:zone,expected_today:today,target_day:day,p_title:title}).abortSignal(controller.signal);
  const after=await supabase.auth.getSession();
  if(!guard()||controller.signal.aborted||r.error||after.error||after.data.session?.user.id!==owner||profileDayKey(new Date(),zone)!==today)return null;
  return parseLearningDayCheck(r.data,owner,today,zone,day,title);
 }catch{return null;}finally{clearTimeout(timer);}
}
