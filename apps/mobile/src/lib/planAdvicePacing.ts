import {Platform} from 'react-native';
import {acknowledgePlanAdviceDay,planAdvicePacingKey,readPlanAdvicePacing} from '@foundation/core';
import storage from './accountStorage';

/** Same owner-private adapter and cross-tab lock as other local reviewed
 * records. Unreadable bytes are not replaced by an empty record. */
export async function planAdviceAlreadyAcknowledged(owner:string,day:string):Promise<boolean>{
 const key=planAdvicePacingKey(owner);if(!key)return false;
 try{return !!readPlanAdvicePacing(await storage.getItem(key),owner)?.days.includes(day);}
 catch{return false;}
}
export async function rememberPlanAdviceAcknowledgement(owner:string,day:string,guard:()=>boolean):Promise<boolean>{
 const key=planAdvicePacingKey(owner);if(!key||!guard())return false;
 const work=async()=>{
  if(!guard())return false;
  const raw=await storage.getItem(key),old=readPlanAdvicePacing(raw,owner);
  if(!old||!guard())return false;
  const next=acknowledgePlanAdviceDay(old,day);if(!next)return false;
  if(next===old)return guard();
  return await storage.compareAndSetItem(key,raw,JSON.stringify(next),guard);
 };
 try{return Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
   await navigator.locks.request('lifequest:'+key,work):await work();}
 catch{return false;}
}
