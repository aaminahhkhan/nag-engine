import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { AccountEventQueues, type EventType, type QueuedEvent } from '@foundation/core';
import { supabase } from './supabase';

async function sendEventToSupabase(owner:string,event:QueuedEvent):Promise<{logged:boolean}> {
  if (!supabase) throw new Error('Supabase client is not initialized');
  const {data:auth,error:authError}=await supabase.auth.getSession();
  if(authError||auth.session?.user.id!==owner)throw new Error('The event account is no longer signed in.');
  // The server independently checks the owner too. A session switch after
  // getSession() but before RPC dispatch cannot assign this event to B.
  const {data,error}=await supabase.rpc('log_owned_event',{
    p_expected_owner:owner,p_client_event_id:event.client_event_id,
    p_type:event.type,p_payload:event.payload,p_screen:event.screen,p_occurred_at:event.occurred_at,
  });
  if(error)throw error;
  if(data?.client_event_id!==event.client_event_id||typeof data.logged!=='boolean')
    throw new Error('Event receipt was not confirmed.');
  return {logged:data.logged};
}

// The old installation-wide queue has no reliable owner. Do not read,
// replay, relabel or delete those historical bytes as part of sign-in.
const eventQueues=new AccountEventQueues(AsyncStorage,sendEventToSupabase);

export async function logEvent(owner:string,type:EventType,payload:Record<string,unknown>={},screen='home',receipt?:{clientEventId:string;occurredAt:string}):Promise<QueuedEvent>{
  const queue=eventQueues.forOwner(owner);
  const queued=await queue.enqueue({
    client_event_id:receipt?.clientEventId??Crypto.randomUUID(),type,payload,screen,occurred_at:receipt?.occurredAt??new Date().toISOString(),
  });
  void queue.flush().catch(()=>{});
  return queued;
}

export async function flushEventQueue(owner:string){return eventQueues.forOwner(owner).flush();}
