import type {SupabaseClient} from '@supabase/supabase-js';
import {readEventHistoryPages,type HistoryCursor,type PersistedHistoryEvent} from '@foundation/core';
export async function fetchAccountEventHistory(client:SupabaseClient,owner:string,now:Date,
 watermark:string|null,before:HistoryCursor|null){
 const earliest=new Date(now.getTime()-14*86400000).toISOString();
 return readEventHistoryPages(async(cursor,limit)=>{
   let query=client.from('events').select('id,user_id,client_event_id,received_at,type,payload,screen,occurred_at')
     .eq('user_id',owner).gte('occurred_at',earliest)
     .order('received_at',{ascending:false}).order('id',{ascending:false}).limit(limit);
   if(watermark)query=query.gte('received_at',watermark);
   if(cursor)query=query.or('received_at.lt.'+cursor.receivedAt+',and(received_at.eq.'+cursor.receivedAt+',id.lt.'+cursor.id+')');
   const {data,error}=await query;
   if(error)throw error;
   return (data??[]) as PersistedHistoryEvent[];
 },before);
}
