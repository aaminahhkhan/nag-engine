import {activePromiseReviewCalendar,activePromiseReviewMatches,parseActivePromiseReviewRows,type ActivePromiseReviewRow} from '@foundation/core';
import {supabase} from './supabase';

export type ActivePromiseScope={owner:string;day:string;zone:string};
const selection='id,user_id,text,check_type,weight,status,starts_at,ends_at,created_at,params';
export async function verifyActivePromiseCalendar(scope:ActivePromiseScope,current:()=>boolean){
 const client=supabase;
 if(!client||!current()||!activePromiseReviewCalendar(scope.owner,scope.day,scope.zone,new Date()))return false;
 const before=await client.auth.getSession();
 if(!current()||before.error||before.data.session?.user.id!==scope.owner)return false;
 const profile=await client.from('profiles').select('user_id,timezone').eq('user_id',scope.owner).single();
 return current()&&!profile.error&&profile.data?.user_id===scope.owner&&profile.data?.timezone===scope.zone&&activePromiseReviewCalendar(scope.owner,scope.day,scope.zone,new Date());
}
/** Reuses the canonical owner/active catalogue limit and verifies the
 * counted response. Never evaluate a promise or call any mutation RPC. */
export async function readActivePromiseReview(scope:ActivePromiseScope,current:()=>boolean,selected?:ActivePromiseReviewRow):Promise<ActivePromiseReviewRow[]>{
 const client=supabase;
 if(!client||!await verifyActivePromiseCalendar(scope,current))throw Error('Calendar unavailable');
 const query=client.from('promises').select(selection,{count:'exact'}).eq('user_id',scope.owner).eq('status','active');
 const response=await (selected?query.eq('id',selected.match.id):query).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(selected?2:101);
 if(!current()||response.error||!await verifyActivePromiseCalendar(scope,current))throw Error('Promise list unavailable');
 const rows=parseActivePromiseReviewRows(response.data,scope.owner,response.count);
 if(!rows||selected&&!activePromiseReviewMatches(selected,rows))throw Error('Changed promise');
 return rows;
}
