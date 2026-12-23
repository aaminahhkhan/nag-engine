import AsyncStorage from '@react-native-async-storage/async-storage';
import {supabase} from './supabase';

export type ShutdownRequest={id:string;reason:string;requestedAt:string};
export type ShutdownReceipt={request_id:string;outcome:'started'|'active'|'disabled'|'expired';cooldown_until:string|null;shutdowns_today:number;server_now:string;duration_seconds:number};
const storageKey=(owner:string)=>'@lifequest/shutdown-recovery/v1/'+owner;
const running=new Map<string,Promise<void>>();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valid=(v:unknown):v is ShutdownRequest=>{
 if(!v||typeof v!=='object')return false;
 const r=v as ShutdownRequest;
 return typeof r.id==='string'&&uuid.test(r.id)&&typeof r.reason==='string'&&r.reason.length>0&&r.reason.length<=80&&
   typeof r.requestedAt==='string'&&Number.isFinite(Date.parse(r.requestedAt));
};
async function serialize<T>(owner:string,work:()=>Promise<T>):Promise<T>{
 const current=(running.get(owner)??Promise.resolve()).then(work);
 const tail=current.then(()=>{},()=>{});
 running.set(owner,tail);
 void tail.then(()=>{if(running.get(owner)===tail)running.delete(owner);});
 return current;
}
async function read(owner:string):Promise<ShutdownRequest|null>{
 const raw=await AsyncStorage.getItem(storageKey(owner));
 if(raw===null)return null;
 const value:unknown=JSON.parse(raw);
 if(!valid(value))throw new Error('X’s cooldown recovery copy is unreadable.');
 return value;
}
async function send(owner:string,request:ShutdownRequest):Promise<ShutdownReceipt>{
 if(!supabase)throw new Error('No connection to confirm X’s break.');
 const {data,error}=await supabase.rpc('apply_owned_shutdown_cooldown',{
  p_expected_owner:owner,p_request_id:request.id,p_reason:request.reason,p_requested_at:request.requestedAt,
 });
 if(error)throw error;
 if(data?.request_id!==request.id||!['started','active','disabled','expired'].includes(data.outcome)||
   !Number.isInteger(data.shutdowns_today)||data.shutdowns_today<0||!Number.isFinite(Date.parse(data.server_now))||
   ((data.outcome==='started'||data.outcome==='active')&&!Number.isFinite(Date.parse(data.cooldown_until))))throw new Error('X’s cooldown was not confirmed.');
 await AsyncStorage.removeItem(storageKey(owner));
 return data as ShutdownReceipt;
}
export async function confirmShutdown(owner:string,request:ShutdownRequest):Promise<ShutdownReceipt>{
 if(!valid(request))throw new Error('Invalid cooldown request.');
 return serialize(owner,async()=>{
  const pending=await read(owner);
  if(pending)return send(owner,pending);
  await AsyncStorage.setItem(storageKey(owner),JSON.stringify(request));
  return send(owner,request);
 });
}
export async function recoverShutdown(owner:string):Promise<ShutdownReceipt|null>{
 return serialize(owner,async()=>{const pending=await read(owner);return pending?send(owner,pending):null;});
}
