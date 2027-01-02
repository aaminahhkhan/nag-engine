import {parsePromiseHistory,parseHistoryCorrections,parsePrayerEvidenceCorrections,type PromiseHistory,type VowCorrection,type PrayerEvidenceCorrection} from '@foundation/core';
import {supabase} from './supabase';

export type PromiseResultPage={history:PromiseHistory;corrections:VowCorrection[];prayerCorrections:PrayerEvidenceCorrection[]};
/** Shared owner-scoped history reader; neither the Chat route nor the
 * canonical Promises route runs an evaluation or modifies a receipt. */
export async function readPromiseResultPage(owner:string,promiseId:string,prayerEvidence:boolean,before:string|null,pageSize=10):Promise<PromiseResultPage>{
 const client=supabase;if(!client)throw Error('Couldn’t verify saved results. Try again.');
 const session=await client.auth.getSession();
 if(session.error||session.data.session?.user.id!==owner)throw Error('Account changed. No results were opened.');
 let query=client.from('promise_results').select('id,user_id,promise_id,result_date,result,trust_delta,recovery_evidence')
  .eq('user_id',owner).eq('promise_id',promiseId).order('result_date',{ascending:false}).limit(pageSize+1);
 if(before)query=query.lt('result_date',before);
 const response=await query;
 const history=!response.error&&parsePromiseHistory(response.data,owner,promiseId,{before:before??undefined,pageSize});
 if(!history)throw Error('Couldn’t verify saved results. Try again.');
 const ids=history.rows.map(row=>row.id);
 const saved=ids.length?await client.from('vow_result_corrections').select('id,user_id,promise_id,result_id,result_date,original_result,original_trust_delta,result,trust_delta,personal_review_day')
  .eq('user_id',owner).eq('promise_id',promiseId).in('result_id',ids).limit(30):{data:[],error:null};
 const prayerSaved=prayerEvidence&&ids.length?await client.from('prayer_promise_corrections').select('id,user_id,promise_id,result_id,result_date,original_result,original_trust_delta,result,trust_delta')
  .eq('user_id',owner).eq('promise_id',promiseId).in('result_id',ids).limit(30):{data:[],error:null};
 const after=await client.auth.getSession();
 if(after.error||after.data.session?.user.id!==owner)throw Error('Account changed. No results were opened.');
 const corrections=!saved.error&&parseHistoryCorrections(saved.data,owner,promiseId,history.rows);
 if(!corrections)throw Error('Couldn’t verify saved corrections. Try again.');
 const prayerCorrections=!prayerSaved.error&&parsePrayerEvidenceCorrections(prayerSaved.data,owner,promiseId,history.rows);
 if(!prayerCorrections)throw Error('Couldn’t verify saved prayer corrections. Try again.');
 return {history,corrections,prayerCorrections};
}
