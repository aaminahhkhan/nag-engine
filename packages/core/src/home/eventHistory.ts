import type {Event} from '../rules/types';

export type HistoryCursor={receivedAt:string;id:string};
export type PersistedHistoryEvent=Event&{id?:string;received_at?:string|Date};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function cursorOf(row:PersistedHistoryEvent):HistoryCursor|null{
 const received=row.received_at instanceof Date?row.received_at.toISOString():row.received_at;
 if(!received||!Number.isFinite(Date.parse(received))||typeof row.id!=='string'||!uuid.test(row.id))return null;
 // ISO timestamps from PostgreSQL can include >3 fractional digits. Preserve
 // the original value, otherwise a keyset cursor can skip tied receipts.
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(received))return null;
 return {receivedAt:received,id:row.id};
}

/** Keyset scan of the newest received records, not the oldest N events.
 * A partial scan can resume on the next refresh, rather than silently treating
 * incomplete history as authoritative. The fetcher applies owner/time filters. */
export async function readEventHistoryPages(fetchPage:(before:HistoryCursor|null,limit:number)=>Promise<PersistedHistoryEvent[]>,
 before:HistoryCursor|null=null,pageSize=500,maxPages=8){
 const rows:PersistedHistoryEvent[]=[];
 let cursor=before;
 let newestReceivedAt:string|null=null;
 for(let page=0;page<maxPages;page++){
   const items=await fetchPage(cursor,pageSize);
   if(!Array.isArray(items)||items.length>pageSize)throw new Error('Invalid history page.');
   if(!newestReceivedAt&&items.length)newestReceivedAt=cursorOf(items[0])?.receivedAt??null;
   rows.push(...items);
   if(items.length<pageSize)return {rows,complete:true as const,nextBefore:null,newestReceivedAt};
   const next=cursorOf(items[items.length-1]);
   if(!next|| (cursor&&next.receivedAt===cursor.receivedAt&&next.id===cursor.id))throw new Error('History cursor did not advance.');
   cursor=next;
 }
 return {rows,complete:false as const,nextBefore:cursor,newestReceivedAt};
}

function sortedJson(value:unknown):string{
 if(value===undefined)return '';
 if(Array.isArray(value))return '['+value.map(sortedJson).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.entries(value as Record<string,unknown>).sort(([a],[b])=>a.localeCompare(b)).map(([key,v])=>JSON.stringify(key)+':'+sortedJson(v)).join(',')+'}';
 return JSON.stringify(value)??'';
}
function identity(event:Event):string{
 return event.client_event_id?'receipt:'+event.client_event_id:event.id?'server:'+event.id:
   'local:'+event.type+':'+new Date(event.occurred_at).getTime()+':'+(event.screen??'')+':'+sortedJson(event.payload);
}
/** Merge by actual event receipt, not milliseconds alone. Two different
 * tasks or pokes in the same millisecond are legitimate distinct events. */
export function mergeEventHistory(current:readonly Event[],server:readonly Event[],now:Date):Event[]{
 const cutoff=now.getTime()-15*86400000;
 const map=new Map<string,Event>();
 for(const event of [...current,...server]){
   const at=new Date(event.occurred_at).getTime();
   if(!Number.isFinite(at)||at<cutoff)continue;
   const key=identity(event),old=map.get(key);
   if(old)map.set(key,{...old,...event,payload:{...(old.payload??{}),...(event.payload??{})}});
   else map.set(key,event);
 }
 return [...map.values()].sort((a,b)=>new Date(a.occurred_at).getTime()-new Date(b.occurred_at).getTime());
}
