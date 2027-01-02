/** Ordinary week refresh must not trust the backend's implicit row cap.
 * Stable ID cursors, explicit owner validation and bounded URLs preserve
 * all rows in a verified read. The bound is a safety failure, not an
 * account/task quota; callers must never publish a partial snapshot. */
export const AGENDA_READ_PAGE=100;
export const AGENDA_READ_MAX_PAGES=100;
export const AGENDA_TASK_ID_BATCH=64;
type Identified={id:string;user_id?:string};
type Page<T>={data:T[]|null;error?:unknown;count?:number|null};
type Read<T>={data:T[];error:null}|{data:null;error:{message:string}};
const incomplete=<T>():Read<T>=>({data:null,error:{message:'Couldn’t verify the complete saved Agenda. Refresh to try again.'}});
const isOwned=(row:Identified,owner:string)=>typeof row?.id==='string'&&!!row.id&&(row.user_id===undefined||row.user_id===owner);
export async function readAgendaPages<T extends Identified>(owner:string,current:()=>boolean,
 read:(after:string|null,limit:number)=>PromiseLike<Page<T>>):Promise<Read<T>>{
 const all:T[]=[];let after:string|null=null,expected:number|null=null;
 for(let page=0;page<AGENDA_READ_MAX_PAGES;page++){
  if(!current())return incomplete();
  let result:Page<T>;try{result=await read(after,AGENDA_READ_PAGE);}catch{return incomplete();}
  if(!current()||result.error||!Array.isArray(result.data)||result.data.length>AGENDA_READ_PAGE)return incomplete();
  if(page===0&&result.count!=null){
   if(!Number.isSafeInteger(result.count)||result.count<result.data.length)return incomplete();
   expected=result.count;
  }
  const rows=[...result.data];
  if(rows.some(row=>!isOwned(row,owner)))return incomplete();
  rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  for(const row of rows){
   if(after!==null&&row.id<=after)return incomplete();
   all.push(row);after=row.id;
  }
  if(expected!==null&&all.length>expected)return incomplete();
  // A known exact count also handles a server with a smaller row cap.
  // Require the terminal page/count; never publish a prefix after failure.
  if(rows.length===0)return expected===null||expected===all.length?{data:all,error:null}:incomplete();
  if(rows.length<AGENDA_READ_PAGE&&(expected===null||expected===all.length))return {data:all,error:null};
 }
 return incomplete();
}
export async function readAgendaTaskMetadata<T extends Identified>(ids:readonly string[],owner:string,current:()=>boolean,
 read:(ids:string[])=>PromiseLike<Page<T>>):Promise<Read<T>>{
 const distinct=[...new Set(ids)],all:T[]=[];
 // Keep each query URL short and cap concurrent calls. Fail as a whole if
 // the source no longer exists or another device invalidated this refresh.
 for(let start=0;start<distinct.length;start+=AGENDA_TASK_ID_BATCH*4){
  if(!current())return incomplete();
  const batches=Array.from({length:Math.min(4,Math.ceil((distinct.length-start)/AGENDA_TASK_ID_BATCH))},(_,n)=>distinct.slice(start+n*AGENDA_TASK_ID_BATCH,start+(n+1)*AGENDA_TASK_ID_BATCH));
  let results:Page<T>[];try{results=await Promise.all(batches.map(read));}catch{return incomplete();}
  if(!current())return incomplete();
  for(let i=0;i<batches.length;i++){
   const result=results[i],wanted=new Set(batches[i]),seen=new Set<string>();
   if(result.error||!Array.isArray(result.data)||result.data.some(row=>!isOwned(row,owner)))return incomplete();
   for(const row of result.data){
    // Do not use unrelated rows even if a test transport overreturns.
    if(!wanted.has(row.id))continue;
    if(seen.has(row.id))return incomplete();
    seen.add(row.id);all.push(row);
   }
   if(seen.size!==wanted.size)return incomplete();
  }
 }
 return {data:all,error:null};
}
