import {parseSavedTaskLookup,profileDayKey,readProjectTaskLinks,readProjectTaskRecord,readRoutineTaskReference,readRoutineTaskRecord,validProjectTaskLinks,type ProjectTaskLink,type SavedTaskQuery} from '@foundation/core';
import {supabase} from './supabase';

export type ProjectTaskLinkScope={owner:string;today:string;zone:string};
const ensureScope=async(scope:ProjectTaskLinkScope,current:()=>boolean,signal:AbortSignal)=>{
 if(!supabase||!current()||signal.aborted||profileDayKey(new Date(),scope.zone)!==scope.today)throw Error('Calendar changed');
 const session=await supabase.auth.getSession();
 if(session.error||session.data.session?.user.id!==scope.owner||!current()||signal.aborted)throw Error('Account changed');
 // Verify the actual account's currently saved zone; only the exact scoped
 // profile row is read. No use of a device timezone or stale profile cache.
 const profile=await supabase.from('profiles').select('user_id,timezone').eq('user_id',scope.owner).abortSignal(signal).single();
 if(profile.error||profile.data?.user_id!==scope.owner||profile.data?.timezone!==scope.zone||!current()||signal.aborted||
    profileDayKey(new Date(),scope.zone)!==scope.today)throw Error('Calendar changed');
};
export async function searchProjectAgendaTasks(scope:ProjectTaskLinkScope,query:SavedTaskQuery,current:()=>boolean,signal:AbortSignal){
 await ensureScope(scope,current,signal);
 const reply=await supabase!.rpc('chat_saved_task_lookup',{expected_owner:scope.owner,expected_zone:scope.zone,expected_today:scope.today,p_title:query.title,start_day:query.start,end_day:query.end}).abortSignal(signal);
 await ensureScope(scope,current,signal);
 const result=reply.error?null:parseSavedTaskLookup(reply.data,scope.owner,scope.today,scope.zone,query);
 if(!result)throw Error("Could not verify the task search");
 return result;
}
async function readLinkedRows(scope:ProjectTaskLinkScope,links:readonly ProjectTaskLink[],current:()=>boolean,signal:AbortSignal,details=false,routineCorrection=false){
 if(!validProjectTaskLinks(links,scope.owner))throw Error('Invalid Agenda references');
 if(!links.length)return {occurrences:[],tasks:[],corrections:[]};
 // Additional record details are requested only for one explicitly opened link;
 // the same exact owner/ID reads power status summaries and the saved record.
 if((details||routineCorrection)&&links.length!==1)throw Error('Choose one saved record');
 await ensureScope(scope,current,signal);
 const [occurrences,tasks,corrections]=await Promise.all([
  supabase!.from('task_occurrences').select(details?'id,user_id,task_id,occurrence_date,status,scheduled_at,planned_clock,clock_override':'id,user_id,task_id,occurrence_date,status').eq('user_id',scope.owner).in('id',links.map(link=>link.occurrenceId)).abortSignal(signal),
  supabase!.from('tasks').select(details?'id,user_id,title,kind,archived_at,effort,important,duration_min,schedule_time':'id,user_id,title,kind,archived_at').eq('user_id',scope.owner).in('id',links.map(link=>link.taskId)).abortSignal(signal),
  routineCorrection?supabase!.from('task_history_corrections').select('user_id,occurrence_id,task_id,source_day,original_status,reported_status,revision').eq('user_id',scope.owner).eq('occurrence_id',links[0].occurrenceId).order('revision',{ascending:false}).limit(1).abortSignal(signal):Promise.resolve({data:[],error:null}),
 ]);
 await ensureScope(scope,current,signal);
 if(occurrences.error||tasks.error||corrections.error)throw Error('Could not verify these saved Agenda references');
 return {occurrences:occurrences.data,tasks:tasks.data,corrections:corrections.data};
}
export async function readProjectAgendaLinks(scope:ProjectTaskLinkScope,links:readonly ProjectTaskLink[],current:()=>boolean,signal:AbortSignal){
 const rows=await readLinkedRows(scope,links,current,signal);
 const result=readProjectTaskLinks(links,scope.owner,rows.occurrences,rows.tasks);
 if(!result)throw Error('Could not verify these saved Agenda references');
 return result;
}
export async function readProjectAgendaRecord(scope:ProjectTaskLinkScope,link:ProjectTaskLink,current:()=>boolean,signal:AbortSignal){
 const rows=await readLinkedRows(scope,[link],current,signal,true);
 const result=readProjectTaskRecord(link,scope.owner,rows.occurrences,rows.tasks);
 if(!result)throw Error('Could not verify the exact saved Agenda record');
 return result;
}

/** Routine reads use the same two exact IDs, and only the latest correction
 * for that occurrence; never a current recurrence projection or name search. */
export async function readRoutineAgendaReference(scope:ProjectTaskLinkScope,link:ProjectTaskLink,current:()=>boolean,signal:AbortSignal){
 const rows=await readLinkedRows(scope,[link],current,signal);
 const result=readRoutineTaskReference(link,scope.owner,rows.occurrences,rows.tasks);
 if(!result)throw Error('Could not verify the saved routine occurrence');
 return result;
}
export async function readRoutineAgendaRecord(scope:ProjectTaskLinkScope,link:ProjectTaskLink,current:()=>boolean,signal:AbortSignal){
 const rows=await readLinkedRows(scope,[link],current,signal,true,true);
 const result=readRoutineTaskRecord(link,scope.owner,rows.occurrences,rows.tasks,rows.corrections,scope.today);
 if(!result)throw Error('Could not verify the exact routine record');
 return result;
}
