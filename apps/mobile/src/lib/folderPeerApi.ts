import {supabase} from './supabase';
import {browserOwnerId} from './ownedBrowserRecordStore';
import {peerDeviceProof} from './folderPeerCrypto';
import type {PeerCredential} from './folderPeerStore';
export type PeerPhase='none'|'invited'|'requested'|'active';
export type PeerOutcome='pending'|'received'|'expired'|'discarded';
export type PeerList={status:PeerPhase;generation:number;pair_id:string|null;expires_at:string|null};
export type PeerStatus={status:'invited'|'requested'|'active'|'published'|'known_message'|'discarded';phase:Exclude<PeerPhase,'none'>;role:'sender'|'receiver';pair_id:string;scope_id:string;receiver_id:string|null;generation:number;expires_at:string;sequence:number;message_id:string|null;message_outcome:PeerOutcome|null;pending_expires_at:string|null};
export type PeerReceived={status:'received';pair_id:string;scope_id:string;sequence:number;message_id:string;sealed:string};
export type PeerResult=PeerList|PeerStatus|PeerReceived|{status:'changed'|'unavailable'}|{status:'revoked';pair_id:string};
export type PeerOperation='list'|'invite'|'join'|'status'|'approve'|'revoke'|'publish'|'receive'|'discard';
const uuid=(v:unknown):v is string=>typeof v==='string'&&browserOwnerId.test(v);
const date=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const int=(v:unknown,min=0,max=1e15):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export async function peerOwnerCurrent(owner:string,current:()=>boolean){
 if(!supabase||!current())return false;
 const s=await supabase.auth.getSession();return !s.error&&s.data.session?.user.id===owner&&current();
}
export async function peerDeviceFields(credential:PeerCredential){
 return {pair_id:credential.pairId,device_id:credential.deviceId,proof:await peerDeviceProof(credential.owner,credential.pairId,credential.deviceId,credential.proofKey)};
}
export async function peerRpc(owner:string,operation:PeerOperation,request:Record<string,unknown>,current:()=>boolean):Promise<PeerResult>{
 if(!supabase||!await peerOwnerCurrent(owner,current))throw Error('Account changed.');
 const {data,error}=await supabase.rpc('lifequest_folder_peer',{expected_owner:owner,operation,request});
 if(error||!await peerOwnerCurrent(owner,current)||data?.owner_id!==owner)throw Error('Connection request could not be confirmed.');
 const r=data as Record<string,unknown>,s=r.status;
 if(s==='changed'&&(operation==='invite'||operation==='publish')||s==='unavailable'&&operation!=='list'&&operation!=='invite')return {status:s};
 if(operation==='list'){
  if(int(r.generation)&&((s==='none'&&r.pair_id===null&&r.expires_at===null)||(['invited','requested','active'].includes(String(s))&&uuid(r.pair_id)&&date(r.expires_at))))
   return {status:s as PeerPhase,generation:r.generation,pair_id:r.pair_id as string|null,expires_at:r.expires_at as string|null};
 }else if(operation==='revoke'&&s==='revoked'&&r.pair_id===request.pair_id&&uuid(r.pair_id))return {status:s,pair_id:r.pair_id};
 else if(operation==='receive'&&s==='received'&&r.pair_id===request.pair_id&&uuid(r.pair_id)&&uuid(r.scope_id)&&r.sequence===request.sequence&&int(r.sequence,1,1e9)&&r.message_id===request.message_id&&uuid(r.message_id)&&typeof r.sealed==='string'&&r.sealed.length<=21884&&r.sealed.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(r.sealed))
  return {status:s,pair_id:r.pair_id,scope_id:r.scope_id,sequence:r.sequence,message_id:r.message_id,sealed:r.sealed};
 else if(operation!=='receive'&&operation!=='revoke'){
  const phase=String(r.phase),role=r.role,seq=r.sequence,msg=r.message_id,outcome=r.message_outcome;
  const statusOK=operation==='invite'?s==='invited'&&phase==='invited'&&role==='sender':
   operation==='join'?s===phase&&['requested','active'].includes(phase)&&role==='receiver':
   operation==='approve'?s==='active'&&phase==='active'&&role==='sender'&&r.receiver_id===request.receiver_id:
   operation==='publish'?(s==='published'||s==='known_message')&&phase==='active'&&role==='sender'&&r.scope_id===request.scope_id&&seq===request.sequence&&msg===request.message_id:
   operation==='discard'?s==='discarded'&&phase==='active'&&role==='sender'&&seq===request.sequence&&msg===request.message_id:
   s===phase&&['invited','requested','active'].includes(phase);
  const messageOK=seq===0&&msg===null&&outcome===null&&r.pending_expires_at===null||
   int(seq,1,1e9)&&uuid(msg)&&['pending','received','expired','discarded'].includes(String(outcome))&&
   (outcome==='pending'?date(r.pending_expires_at):r.pending_expires_at===null);
  if(statusOK&&messageOK&&(phase==='invited'?r.receiver_id===null:uuid(r.receiver_id))&&r.pair_id===request.pair_id&&uuid(r.pair_id)&&uuid(r.scope_id)&&int(r.generation,1)&&date(r.expires_at)&&(role==='sender'||role==='receiver'))
   return {status:s,phase,role,pair_id:r.pair_id,scope_id:r.scope_id,receiver_id:r.receiver_id,generation:r.generation,expires_at:r.expires_at,sequence:seq,message_id:msg,message_outcome:outcome,pending_expires_at:r.pending_expires_at} as PeerStatus;
 }
 throw Error('Unexpected paired connection receipt.');
}
export const isPeerStatus=(result:PeerResult):result is PeerStatus=>'role'in result;
export function exactPeerStatus(result:PeerResult,credential:PeerCredential):result is PeerStatus{
 return isPeerStatus(result)&&result.role===credential.role&&result.pair_id===credential.pairId&&(credential.scopeId===null||result.scope_id===credential.scopeId)&&(credential.role!=='receiver'||result.receiver_id===credential.deviceId);
}
