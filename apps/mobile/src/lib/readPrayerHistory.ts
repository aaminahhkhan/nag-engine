import {parseSavedPrayerHistory,profileDayKey,progressHistoryDays,validPrayerHistoryAnchor,type ProgressWindow} from '@foundation/core';
import {supabase} from './supabase';

export type PrayerHistoryScope={owner:string;today:string;anchor?:string;zone:string;window:ProgressWindow};
export async function readPrayerHistory(scope:PrayerHistoryScope,current:()=>boolean,signal:AbortSignal){
 const client=supabase,anchor=scope.anchor??scope.today,dates=validPrayerHistoryAnchor(anchor,scope.today)?progressHistoryDays(anchor,scope.window):[];
 if(!client||!dates.length)throw Error('Calendar unavailable');
 const verify=async()=>{
  if(!current()||signal.aborted||profileDayKey(new Date(),scope.zone)!==scope.today)throw Error('Calendar changed');
  const session=await client.auth.getSession();
  if(!current()||signal.aborted||session.error||session.data.session?.user.id!==scope.owner)throw Error('Account changed');
  const profile=await client.from('profiles').select('user_id,timezone').eq('user_id',scope.owner).abortSignal(signal).single();
  if(!current()||signal.aborted||profile.error||profile.data?.user_id!==scope.owner||profile.data?.timezone!==scope.zone||profileDayKey(new Date(),scope.zone)!==scope.today)throw Error('Calendar changed');
 };
 await verify();
 // Existing owner-only RLS, bounded 5 rows for each saved calendar date plus
 // lookahead. This never calls the provider, ensures a date, or writes a mark.
 const response=await client.from('prayer_occurrences').select('user_id,id,prayer,occurrence_date,window_start,window_end,status,marked_at,within_window',{count:'exact'})
  .eq('user_id',scope.owner).gte('occurrence_date',dates[0]).lte('occurrence_date',anchor)
  .order('occurrence_date',{ascending:false}).limit(dates.length*5+1).abortSignal(signal);
 if(!current()||signal.aborted||response.error||!Array.isArray(response.data)||response.count!==response.data.length)throw Error('History unavailable');
 const history=parseSavedPrayerHistory(response.data,scope.owner,anchor,scope.zone,scope.window);
 if(!history)throw Error('Unverified prayer history');
 await verify();
 return history;
}
