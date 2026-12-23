import AsyncStorage from '@react-native-async-storage/async-storage';
import {supabase} from './supabase';
export type ToggleLockRequest={triggerEventId:string;occurrenceId:string;revertEventId:string;taskId:string};
export type ToggleLockResult={outcome:'locked'|'changed'|'expired';trigger_event_id:string;task_id:string;locked_until?:string;reverted?:boolean};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valid=(r:unknown):r is ToggleLockRequest=>!!r&&typeof r==='object'&&['triggerEventId','occurrenceId','revertEventId','taskId'].every(key=>typeof (r as Record<string,unknown>)[key]==='string'&&uuid.test((r as Record<string,string>)[key]));
const key=(owner:string)=>'@lifequest/toggle-lock-recovery/v1/'+owner;
const locks=new Map<string,Promise<void>>();
async function serialized<T>(owner:string,work:()=>Promise<T>):Promise<T>{
 const result=(locks.get(owner)??Promise.resolve()).then(work);
 locks.set(owner,result.then(()=>{},()=>{}));
 return result;
}
async function read(owner:string){
 const raw=await AsyncStorage.getItem(key(owner));
 if(raw===null)return [];
 const rows:unknown=JSON.parse(raw);
 if(!Array.isArray(rows)||!rows.every(valid))throw new Error('Lock recovery storage is unreadable.');
 return rows;
}
async function apply(owner:string,request:ToggleLockRequest):Promise<ToggleLockResult>{
 if(!supabase)throw new Error('Could not connect to confirm the lock.');
 const {data,error}=await supabase.rpc('apply_owned_toggle_lock',{
  p_expected_owner:owner,p_trigger_event_id:request.triggerEventId,p_occurrence_id:request.occurrenceId,p_revert_event_id:request.revertEventId,
 });
 if(error)throw error;
 if(data?.trigger_event_id!==request.triggerEventId||data.task_id!==request.taskId||!['locked','changed','expired'].includes(data.outcome)||
   (data.outcome==='locked'&&(!data.locked_until||!Number.isFinite(Date.parse(data.locked_until)))))throw new Error('Lock result was not confirmed.');
 return data as ToggleLockResult;
}
export async function confirmToggleLock(owner:string,request:ToggleLockRequest):Promise<ToggleLockResult>{
 if(!valid(request))throw new Error('Invalid lock recovery request.');
 return serialized(owner,async()=>{
   const before=await read(owner);
   const prior=before.find(r=>r.triggerEventId===request.triggerEventId);
   if(prior&&JSON.stringify(prior)!==JSON.stringify(request))throw new Error('Lock recovery request differs.');
   const pending=prior?before:[...before,request];
   if(!prior){try{await AsyncStorage.setItem(key(owner),JSON.stringify(pending));}catch{throw new Error('Could not save the lock recovery copy. Nothing was sent.');}}
   const result=await apply(owner,request);
   await AsyncStorage.setItem(key(owner),JSON.stringify(pending.filter(r=>r.triggerEventId!==request.triggerEventId)));
   return result;
 });
}
export async function recoverToggleLocks(owner:string):Promise<ToggleLockResult[]>{
 return serialized(owner,async()=>{
   const pending=await read(owner),results:ToggleLockResult[]=[];
   let remaining=pending;
   for(const request of pending){
     const result=await apply(owner,request);results.push(result);
     remaining=remaining.filter(r=>r.triggerEventId!==request.triggerEventId);
     await AsyncStorage.setItem(key(owner),JSON.stringify(remaining));
   }
   return results;
 });
}
