import {describe,it,expect} from 'vitest';
import {readEventHistoryPages,mergeEventHistory,type PersistedHistoryEvent,type Event} from '../src';
const received='2026-12-23T08:00:00.123456+00:00';
const rows=Array.from({length:7},(_,i):PersistedHistoryEvent=>({id:'00000000-0000-4000-8000-00000000000'+(9-i),
 client_event_id:'c'+i,type:'x_poked',screen:'home',payload:{count:1},occurred_at:'2026-12-23T08:00:00Z',received_at:received}));
describe('owner event history completeness',()=>{
 it('reads newest pages with stable tie cursors and resumes a bounded scan',async()=>{
   const calls:Array<string|null>=[];
   const fetch=async(before:{receivedAt:string;id:string}|null,limit:number)=>{
     calls.push(before?.id??null);
     if(before)expect(before.receivedAt).toBe(received);
     const start=before?rows.findIndex(x=>x.id===before.id)+1:0;
     return rows.slice(start,start+limit);
   };
   const first=await readEventHistoryPages(fetch,null,2,2);
   expect(first.complete).toBe(false);expect(first.rows).toEqual(rows.slice(0,4));expect(first.nextBefore?.id).toBe(rows[3].id);
   const second=await readEventHistoryPages(fetch,first.nextBefore,2,2);
   expect(second.complete).toBe(true);expect([...first.rows,...second.rows]).toEqual(rows);
   expect(calls).toEqual([null,rows[1].id,rows[3].id,rows[5].id]);
 });
 it('fails a non-advancing pagination cursor instead of falsely claiming completeness',async()=>{
   await expect(readEventHistoryPages(async()=>rows.slice(0,2),null,2,3)).rejects.toThrow('did not advance');
 });
 it('merges the same receipt despite different local/server times and keeps distinct events at equal timestamps',()=>{
   const time='2026-12-23T08:00:00Z';
   const local:Event={client_event_id:'a',type:'task_completed',payload:{task_id:'task-a',task_title:'Alpha'},occurred_at:time,screen:'chat'};
   const server:Event={...local,id:'db-a',occurred_at:'2026-12-23T08:00:01Z',payload:{task_id:'task-a',xp:5}};
   const other:Event={client_event_id:'b',type:'task_completed',payload:{task_id:'task-b'},occurred_at:time};
   const old:Event={type:'x_poked',occurred_at:'2026-11-01T00:00:00Z'};
   const merged=mergeEventHistory([local,old],[server,other],new Date('2026-12-23T08:05:00Z'));
   expect(merged).toHaveLength(2);expect(merged.find(e=>e.client_event_id==='a')?.payload).toEqual({task_id:'task-a',task_title:'Alpha',xp:5});
   expect(merged.find(e=>e.client_event_id==='a')?.occurred_at).toBe(server.occurred_at);
 });
});
