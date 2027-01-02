import {parsePrayerTodayRows,profileDayKey,type PrayerTodayRows} from '@foundation/core';
import {supabase} from './supabase';
export type PrayerTodayScope={owner:string;today:string;zone:string};
export type PrayerTodayResult={state:'off'|'location'|'review'}|{state:'ready';source:PrayerTodayRows};
export async function readPrayerToday(scope:PrayerTodayScope,current:()=>boolean,signal:AbortSignal):Promise<PrayerTodayResult>{
 const client=supabase,valid=()=>current()&&!signal.aborted&&profileDayKey(new Date(),scope.zone)===scope.today;
 if(!client||!valid())throw Error('Calendar unavailable');
 const verify=async()=>{
  const session=await client.auth.getSession();
  if(!valid()||session.error||session.data.session?.user.id!==scope.owner)throw Error('Account changed');
  const r=await client.from('profiles').select('user_id,timezone,prayer_location').eq('user_id',scope.owner).abortSignal(signal).single();
  const after=await client.auth.getSession();
  if(!valid()||r.error||r.data?.user_id!==scope.owner||r.data?.timezone!==scope.zone||after.error||after.data.session?.user.id!==scope.owner)throw Error('Calendar changed');
  return r.data.prayer_location;
 };
 const loc=await verify(),fingerprint=JSON.stringify(loc);
 const state=loc?.timezone_review_required===true?'review':loc?.enabled===false?'off':!loc||typeof loc.lat!=='number'||typeof loc.lng!=='number'||!Number.isFinite(loc.lat)||!Number.isFinite(loc.lng)||Math.abs(loc.lat)>90||Math.abs(loc.lng)>180?'location':null;
 if(state){if(JSON.stringify(await verify())!==fingerprint||!valid())throw Error('Prayer settings changed');return {state};}
 const prior=new Date(Date.parse(scope.today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 // Exact count + lookahead, one current and one previous saved day only.
 // Existing RLS, no provider, ensure, lock, permission or mutation.
 const r=await client.from('prayer_occurrences').select('user_id,id,prayer,occurrence_date,window_start,window_end,status,marked_at,within_window',{count:'exact'})
  .eq('user_id',scope.owner).gte('occurrence_date',prior).lte('occurrence_date',scope.today).order('occurrence_date',{ascending:false}).limit(11).abortSignal(signal);
 if(!valid()||r.error||!Array.isArray(r.data)||r.count!==r.data.length)throw Error('Prayer records unavailable');
 const source=parsePrayerTodayRows(r.data,scope.owner,scope.today,scope.zone);
 if(!source||JSON.stringify(await verify())!==fingerprint||!valid())throw Error('Unverified prayer windows');
 return {state:'ready',source};
}
