import { parseMemorySyncView, type MemoryEntry, type MemorySyncView } from '@foundation/core';
import { supabase } from './supabase';

type Result = {view:MemorySyncView}|{error:string;stale?:boolean};
const unavailable='Cloud memory is not available right now. Your device notes have not been changed.';
function errorResult(error:{code?:string;message?:string}|null):{error:string;stale?:boolean}{
  if(error?.message?.includes('stale_review'))return {error:'Another device changed these notes. Refresh and review again.',stale:true};
  if(error?.message?.includes('account_changed')||error?.message?.includes('authentication_required'))
    return {error:'Your account changed. Sign in again before sharing memory.'};
  return {error:unavailable};
}
export async function readCloudMemory(owner:string,today:string):Promise<Result>{
  if(!supabase||!owner)return {error:unavailable};
  try{
    const {data,error}=await supabase.rpc('lifequest_memory_sync_read',{expected_owner:owner});
    if(error)return errorResult(error);
    const view=parseMemorySyncView(data,today);
    return view?{view}:{error:'Cloud memory returned an unreadable record. No data was replaced.'};
  }catch{return {error:unavailable};}
}
export async function writeCloudMemory(owner:string,today:string,action:'enable'|'replace'|'disable',
  revision:number,notes?:readonly MemoryEntry[]):Promise<Result>{
  if(!supabase||!owner)return {error:unavailable};
  try{
    const {data,error}=await supabase.rpc('lifequest_memory_sync_write',{
      expected_owner:owner,action,reviewed_revision:revision,selected_notes:notes??null,
    });
    if(error)return errorResult(error);
    // A server acknowledgement is not enough if the next state can't be read.
    // Do not silently retry a mutation after an ambiguous outcome.
    if(!data||typeof data.revision!=='number'||typeof data.enabled!=='boolean')
      return {error:'Cloud response is uncertain. Refresh status before changing anything again.'};
    const current=await readCloudMemory(owner,today);
    if('error' in current)return {error:'Change was acknowledged, but the final state couldn’t be read. Refresh status before changing anything again.'};
    if(current.view.revision!==data.revision||current.view.enabled!==data.enabled)
      return {error:'Another device changed cloud memory after this write. Refresh and review again.',stale:true};
    return current;
  }catch{return {error:'Cloud response is uncertain. Refresh status before changing anything again.'};}
}
