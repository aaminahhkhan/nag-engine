import {parseSavedTaskLookup,profileDayKey,readProjectTaskLinks,validProjectTaskLinks,type ProjectTaskLink,type SavedTaskQuery} from '@foundation/core';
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
export async function readProjectAgendaLinks(scope:ProjectTaskLinkScope,links:readonly ProjectTaskLink[],current:()=>boolean,signal:AbortSignal){
 if(!validProjectTaskLinks(links,scope.owner))throw Error('Invalid Agenda references');
 if(!links.length)return [];
 await ensureScope(scope,current,signal);
 // Both independent tables already have owner RLS. Explicit owner and
 // bounded exact IDs are also checked in the query and response decoder.
 const [occurrences,tasks]=await Promise.all([
  supabase!.from('task_occurrences').select('id,user_id,task_id,occurrence_date,status').eq('user_id',scope.owner).in('id',links.map(link=>link.occurrenceId)).abortSignal(signal),
  supabase!.from('tasks').select('id,user_id,title,kind,archived_at').eq('user_id',scope.owner).in('id',links.map(link=>link.taskId)).abortSignal(signal),
 ]);
 await ensureScope(scope,current,signal);
 const result=occurrences.error||tasks.error?null:readProjectTaskLinks(links,scope.owner,occurrences.data,tasks.data);
 if(!result)throw Error("Could not verify these saved Agenda references");
 return result;
}
