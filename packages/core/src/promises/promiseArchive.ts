import type {PromiseItem} from './promiseValidation';
import {parseTimestampIdCursor,compareTimestampIdCursor,timestampIdBeforeFilter,type TimestampIdCursor} from '../shared/timestampIdCursor';

export type PromiseArchiveCursor=TimestampIdCursor;
export const PROMISE_RECENT_LIMIT=50;
export const PROMISE_ARCHIVE_PAGE=20;
const types=new Set(['task_linked','time_based','prayer_linked','streak','proof','app_usage','vow']);
const past=new Set(['kept','broken','ended']);

export function promiseArchiveCursor(row:Pick<PromiseItem,'id'|'created_at'>):PromiseArchiveCursor|null{
  return parseTimestampIdCursor(row.id,row.created_at);
}
export const comparePromiseCursor=compareTimestampIdCursor;
export function promiseArchiveFilter(cursor:PromiseArchiveCursor):string|null{
  return timestampIdBeforeFilter(cursor);
}
type OwnedPromise=PromiseItem&{user_id:string};
function parseRow(value:unknown,owner:string,active:boolean):OwnedPromise|null{
  if(!value||typeof value!=='object')return null;
  const row=value as OwnedPromise;
  if(row.user_id!==owner||typeof row.id!=='string'||typeof row.created_at!=='string'||!promiseArchiveCursor(row)||
    typeof row.text!=='string'||!row.text.trim()||!types.has(row.check_type)||!Number.isSafeInteger(row.weight)||
    (active?row.status!=='active':!past.has(row.status))||typeof row.starts_at!=='string'||!Number.isFinite(Date.parse(row.starts_at))||
    (row.ends_at!==null&&(typeof row.ends_at!=='string'||!Number.isFinite(Date.parse(row.ends_at)))))return null;
  return row;
}
export function parseRecentPromiseOverflow(raw:unknown,owner:string):{rows:PromiseItem[];before:PromiseArchiveCursor}|null{
  if(!Array.isArray(raw)||raw.length!==PROMISE_RECENT_LIMIT+1)return null;
  const rows:PromiseItem[]=[];let last:PromiseArchiveCursor|null=null;
  for(const value of raw){
    const row=parseRow(value,owner,(value as OwnedPromise|null)?.status==='active'),cursor=row&&promiseArchiveCursor(row);
    if(!row||!cursor||(last&&comparePromiseCursor(cursor,last)>=0)||rows.some(saved=>saved.id===row.id))return null;
    rows.push(row);last=cursor;
  }
  const recent=rows.slice(0,PROMISE_RECENT_LIMIT);
  return {rows:recent,before:promiseArchiveCursor(recent[recent.length-1])!};
}
export function parseOlderActivePromises(raw:unknown,owner:string):PromiseItem[]|null{
  if(!Array.isArray(raw)||raw.length>100)return null;
  const rows=raw.map(row=>parseRow(row,owner,true));
  if(rows.some(row=>!row)||new Set(rows.map(row=>row?.id)).size!==rows.length)return null;
  return rows as OwnedPromise[];
}
export function parsePromiseArchivePage(raw:unknown,owner:string,before:PromiseArchiveCursor):{rows:PromiseItem[];next:PromiseArchiveCursor|null}|null{
  if(!Array.isArray(raw)||raw.length>PROMISE_ARCHIVE_PAGE+1||!promiseArchiveFilter(before))return null;
  const rows:PromiseItem[]=[];let previous=before;
  for(const value of raw){
    const row=parseRow(value,owner,false),cursor=row&&promiseArchiveCursor(row);
    if(!row||!cursor||comparePromiseCursor(cursor,previous)>=0||rows.some(saved=>saved.id===row.id))return null;
    previous=cursor;rows.push(row);
  }
  const page=rows.slice(0,PROMISE_ARCHIVE_PAGE);
  return {rows:page,next:rows.length>PROMISE_ARCHIVE_PAGE?promiseArchiveCursor(page[page.length-1]):null};
}
