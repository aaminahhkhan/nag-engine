import {parseRecoverySnapshot,profileDayKey,type RecoverySnapshot,type RecentRecoveryScope} from '@foundation/core';
import {supabase} from './supabase';

/** Shared, exact authenticated read; never close or change a day. Only the
 * caller's currently mounted owner/calendar can receive a result. */
export async function readRecoveryDay(scope:RecentRecoveryScope,day:string,stillCurrent:()=>boolean):Promise<RecoverySnapshot>{
 const {owner,today,zone}=scope,client=supabase;
 const valid=()=>stillCurrent()&&profileDayKey(new Date(),zone)===today;
 if(!client||!valid())throw Error('History review changed');
 const {data:auth,error:authError}=await client.auth.getSession();
 if(!valid()||authError||auth.session?.user.id!==owner)throw Error('History owner changed');
 const {data,error}=await client.rpc('recovery_day_snapshot',{expected_owner:owner,expected_zone:zone,requested_day:day});
 if(!valid()||error)throw Error('History unavailable');
 const result=parseRecoverySnapshot(data,owner,today,zone,day);
 if(!result)throw Error('History response changed');
 const {data:after,error:afterError}=await client.auth.getSession();
 if(!valid()||afterError||after.session?.user.id!==owner)throw Error('History owner changed');
 return result;
}
