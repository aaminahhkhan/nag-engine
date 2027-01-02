import {comparePromiseCursor,parseOlderActivePromises,promiseArchiveCursor} from './promiseArchive';
import {parsePromiseProgressMatches,type PromiseProgressMatch} from './promiseProgress';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';

export type ActivePromiseReviewRow={match:PromiseProgressMatch;createdAt:string;signature:string};
const stable=(value:unknown):unknown=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>[k,stable(v)])):value;
/** The canonical active source is bounded at 100 for an invalid/legacy
 * account. Refuse incomplete prefixes instead of presenting a false count. */
export function parseActivePromiseReviewRows(raw:unknown,owner:string,count:number|null):ActivePromiseReviewRow[]|null{
 if(!Array.isArray(raw)||!Number.isSafeInteger(count)||count!==raw.length||!owner)return null;
 const source=parseOlderActivePromises(raw,owner);
 if(!source)return null;
 const rows:ActivePromiseReviewRow[]=[];
 let previous:ReturnType<typeof promiseArchiveCursor>=null;
 for(const row of source){
  const cursor=promiseArchiveCursor(row);
  const parsed=parsePromiseProgressMatches([row],owner,row.text);
  if(!cursor||previous&&comparePromiseCursor(cursor,previous)>=0||!parsed||parsed.rows.length!==1)return null;
  previous=cursor;
  let signature:string;
  try{signature=JSON.stringify(stable({id:row.id,text:row.text,type:row.check_type,weight:row.weight,status:row.status,starts:row.starts_at,ends:row.ends_at,created:row.created_at,params:row.params??null}));}catch{return null;}
  if(signature.length>32768)return null;
  rows.push({match:parsed.rows[0],createdAt:row.created_at,signature});
 }
 return rows;
}
export function activePromiseReviewMatches(expected:ActivePromiseReviewRow,current:readonly ActivePromiseReviewRow[]):boolean{
 return current.length===1&&expected.match.id===current[0].match.id&&expected.signature===current[0].signature;
}
export function activePromiseReviewCalendar(owner:string,day:string,zone:string,at:Date):boolean{
 return !!owner&&validLifeQuestTimezone(zone)&&profileDayKey(at,zone)===day;
}
