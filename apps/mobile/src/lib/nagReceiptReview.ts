import type {SupabaseClient} from '@supabase/supabase-js';
import {buildNagReceiptReview,nagReceiptLowerBound,NAG_RECEIPT_QUERY_LIMIT,type NagReceiptReview,type NagReceiptRow,type NagReceiptScope} from '@foundation/core';

/** One explicit, bounded, owner-filtered read. JSON projections deliberately
 * exclude line_text, task titles, private targets and all unrelated events. */
export async function fetchNagReceiptReview(client:SupabaseClient,scope:NagReceiptScope,isCurrent:()=>boolean):Promise<NagReceiptReview|null>{
 try{
  if(!isCurrent())return null;
  const before=await client.auth.getSession();
  if(before.error||before.data.session?.user.id!==scope.owner||!isCurrent())return null;
  const {data,error}=await client.from('events')
   .select('id,user_id,client_event_id,type,screen,occurred_at,rule_id:payload->>rule_id,sequence_id:payload->>sequence_id,sequence_started_at:payload->>sequence_started_at,beat_index:payload->>beat_index,deferred:payload->>deferred_from_protected_moment')
   .eq('user_id',scope.owner).eq('type','nag_shown').gte('occurred_at',nagReceiptLowerBound(scope)).lte('occurred_at',scope.asOf)
   .order('occurred_at',{ascending:false}).order('id',{ascending:false}).limit(NAG_RECEIPT_QUERY_LIMIT);
  if(error||!Array.isArray(data)||!isCurrent())return null;
  const after=await client.auth.getSession();
  return !after.error&&after.data.session?.user.id===scope.owner&&isCurrent()?buildNagReceiptReview(data as unknown as NagReceiptRow[],scope):null;
 }catch{return null;}
}
