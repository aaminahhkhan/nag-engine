import {parseStoppedRoutineCalendarSources,parseStoppedRoutineHistory,profileDayKey,progressHistoryDays,sameRoutineCalendarSources,type ProgressWindow,type RoutineCalendarCandidate} from '@foundation/core';
import {supabase} from './supabase';

type Scope={owner:string;today:string;zone:string};
const columns='id,user_id,title,kind,effort,important,schedule_time,duration_min,recurrence,routine_start_date,offline_revision,archived_at';
async function ensure(scope:Scope,signal:AbortSignal,guard:()=>boolean){
 if(!supabase||!guard()||signal.aborted||profileDayKey(new Date(),scope.zone)!==scope.today)throw Error('Calendar changed');
 const session=await supabase.auth.getSession();
 if(session.error||session.data.session?.user.id!==scope.owner||!guard()||signal.aborted)throw Error('Account changed');
 const profile=await supabase.from('profiles').select('user_id,timezone').eq('user_id',scope.owner).abortSignal(signal).single();
 if(profile.error||profile.data?.user_id!==scope.owner||profile.data?.timezone!==scope.zone||!guard()||signal.aborted||profileDayKey(new Date(),scope.zone)!==scope.today)throw Error('Calendar changed');
}
export async function readStoppedRoutines(scope:Scope,title:string|null,signal:AbortSignal,guard:()=>boolean,id?:string){
 await ensure(scope,signal,guard);
 let query=supabase!.from('tasks').select(columns).eq('user_id',scope.owner).eq('kind','routine').not('archived_at','is',null);
 if(id)query=query.eq('id',id);
 const r=await query.limit(id?2:501).abortSignal(signal);
 await ensure(scope,signal,guard);
 const rows=r.error?null:parseStoppedRoutineCalendarSources(r.data,scope.owner,title);
 if(!rows||id&&(rows.length!==1||rows[0].source.id!==id))throw Error('Unverified stopped routines');
 return rows;
}
export async function readStoppedRoutineHistory(scope:Scope,candidate:RoutineCalendarCandidate,period:ProgressWindow,signal:AbortSignal,guard:()=>boolean){
 const dates=progressHistoryDays(scope.today,period);
 if(!dates.length||!candidate.archivedAt)throw Error('Invalid stopped history');
 const before=await readStoppedRoutines(scope,null,signal,guard,candidate.source.id);
 if(!sameRoutineCalendarSources(before,[candidate]))throw Error('Changed stopped routine');
 const [occurrences,corrections]=await Promise.all([
  supabase!.from('task_occurrences').select('id,user_id,task_id,occurrence_date,status').eq('user_id',scope.owner).eq('task_id',candidate.source.id).gte('occurrence_date',dates[0]).lte('occurrence_date',scope.today).order('occurrence_date').limit(period+1).abortSignal(signal),
  supabase!.from('task_history_corrections').select('user_id,occurrence_id,task_id,source_day,original_status,reported_status,revision').eq('user_id',scope.owner).eq('task_id',candidate.source.id).gte('source_day',dates[0]).lte('source_day',scope.today).order('revision',{ascending:false}).limit(501).abortSignal(signal)
 ]);
 const after=await readStoppedRoutines(scope,null,signal,guard,candidate.source.id);
 if(!guard()||signal.aborted||!sameRoutineCalendarSources(after,before)||occurrences.error||corrections.error)throw Error('Changed stopped history');
 const history=parseStoppedRoutineHistory(occurrences.data,corrections.data,scope.owner,scope.today,scope.zone,candidate.source,period);
 if(!history)throw Error('Unverified stopped history');
 return history;
}
