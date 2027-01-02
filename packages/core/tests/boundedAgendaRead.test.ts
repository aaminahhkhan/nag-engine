import {describe,it,expect} from 'vitest';
import {AGENDA_READ_PAGE,AGENDA_TASK_ID_BATCH,readAgendaPages,readAgendaTaskMetadata} from '../src';
const rows=Array.from({length:1005},(_,i)=>({id:String(i).padStart(5,'0'),user_id:'owner'}));
describe('complete owner-scoped Agenda refresh',()=>{
 it('reads through a thousand-row cap with unique cursor pages',async()=>{
  const calls:(string|null)[]=[];
  const result=await readAgendaPages('owner',()=>true,async(after,limit)=>{
   calls.push(after);return {data:rows.filter(row=>!after||row.id>after).slice(0,Math.min(limit,1000)),count:after===null?rows.length:null};
  });
  expect(result.data).toEqual(rows);expect(calls).toHaveLength(11);
 });
 it('supports an exact count with a lower response cap',async()=>{
  expect((await readAgendaPages('owner',()=>true,async(after,limit)=>({data:rows.filter(row=>!after||row.id>after).slice(0,Math.min(limit,61)),count:after===null?rows.length:null}))).data).toEqual(rows);
 });
 it('does not return partial data after a failed, repeated, or missing page',async()=>{
  for(const failure of ['error','repeat','empty','foreign']){
   const result=await readAgendaPages('owner',()=>true,async(after,limit)=>after===null?{data:rows.slice(0,limit),count:rows.length}:failure==='error'?{data:null,error:'lost'}:failure==='repeat'?{data:rows.slice(0,limit)}:failure==='foreign'?{data:[{id:'xxxxx',user_id:'other'}]}:{data:[]});
   expect(result.data).toBeNull();expect(result.error).toBeTruthy();
  }
 });
 it('stops after exactly full page plus terminal empty read',async()=>{
  const calls:string[]=[];
  const result=await readAgendaPages('owner',()=>true,async(after,limit)=>{calls.push(after??'initial');return {data:after===null?rows.slice(0,limit):[],count:after===null?limit:null};});
  expect(result.data?.length).toBe(AGENDA_READ_PAGE);expect(calls.length).toBe(2);
 });
 it('refuses a stale refresh and never issues another page',async()=>{
  let current=true,calls=0;
  const result=await readAgendaPages('owner',()=>current,async(_after,limit)=>{calls++;current=false;return {data:rows.slice(0,limit)};});
  expect(result.data).toBeNull();expect(calls).toBe(1);
 });
 it('requests bounded ID groups and deduplicates only input IDs',async()=>{
  const calls:string[][]=[];
  const result=await readAgendaTaskMetadata([...rows.map(r=>r.id),rows[0].id],'owner',()=>true,async ids=>{calls.push(ids);return {data:rows.filter(r=>ids.includes(r.id))};});
  expect(result.data).toEqual(rows);expect(calls.every(ids=>ids.length<=AGENDA_TASK_ID_BATCH)).toBe(true);expect(calls.flat()).toHaveLength(rows.length);
 });
 it('fails on missing or duplicate metadata or wrong-owner bytes',async()=>{
  for(const kind of ['missing','duplicate','foreign']){
   const result=await readAgendaTaskMetadata(rows.map(r=>r.id),'owner',()=>true,async ids=>({data:kind==='missing'?[]:kind==='duplicate'?[rows[0],rows[0]]:[{id:ids[0],user_id:'other'}]}));
   expect(result.data).toBeNull();
  }
 });
});
