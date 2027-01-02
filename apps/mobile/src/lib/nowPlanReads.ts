import {parseAgendaPlanSnapshot,profileDayKey,type AgendaPlanSnapshot} from '@foundation/core';
import {supabase} from './supabase';
export type NowPlanScope={owner:string;today:string;zone:string};
export async function readNowPlan(scope:NowPlanScope,verify:()=>Promise<boolean>,current:()=>boolean,signal:AbortSignal):Promise<AgendaPlanSnapshot>{
 const client=supabase,valid=()=>current()&&!signal.aborted&&profileDayKey(new Date(),scope.zone)===scope.today;
 if(!client||!valid()||!await verify()||!valid())throw Error('Changed local plan');
 const before=await client.auth.getSession();
 if(!valid()||before.error||before.data.session?.user.id!==scope.owner)throw Error('Changed account');
 const response=await client.rpc('reviewed_agenda_plan_snapshot',{expected_owner:scope.owner,expected_zone:scope.zone,expected_today:scope.today,target_day:scope.today}).abortSignal(signal);
 const after=await client.auth.getSession();
 if(!valid()||response.error||after.error||after.data.session?.user.id!==scope.owner||!await verify()||!valid())throw Error('Changed calendar');
 const decoded=parseAgendaPlanSnapshot(response.data,scope.owner,scope.today,scope.today,scope.zone);
 if(!decoded)throw Error('Unverified saved plan');
 return decoded;
}
