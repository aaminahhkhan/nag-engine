import {useEffect,useRef,useState} from 'react';
import {planAdviceDrafts,planAdvicePastRange,planAdviceTitleKey,reviewTaskPlan,parseProgressHistory,parseSavedTaskLookup,profileDayKey,weeklyOverviewContainsDate,planAdviceLaterRange,planAdviceLaterTasks,parseLaterAgendaPage,laterAgendaOffset,type LaterAdvicePlan,type PlanAdviceInput,type PlanAdviceReport,type HomeTaskItem,type PlanCapacitySources,type SavedTaskResult,type ProgressHistory} from '@foundation/core';
import {supabase} from './supabase';
import {planAdviceAlreadyAcknowledged,rememberPlanAdviceAcknowledgement} from './planAdvicePacing';

export type LaterAdvicePrivateReader=(days:readonly string[])=>Promise<ReadonlyMap<string,PlanCapacitySources['privateReminders']>|null>;
export type TaskAdviceContext=PlanCapacitySources & {tasks:readonly HomeTaskItem[];ready:boolean;weekReady?:boolean;laterRevision?:number;laterPrivate?:LaterAdvicePrivateReader;verify?:()=>Promise<boolean>};
const validityMs=120_000,lookupTimeoutMs=4500;
/** One bounded read per exact reviewed draft. Account, calendar, form and
 * loaded plan changes invalidate the snapshot, not the user's draft. A failed
 * history read never forces a task to be delayed, judged or marked. */
export function useTaskPlanAdvice({owner,today,zone,active,revision,inputs,context}:{owner?:string;today:string;zone:string;active:boolean;revision:string;inputs:PlanAdviceInput[];context?:TaskAdviceContext}){
 const drafts=planAdviceDrafts(inputs,today);
 const enabled=!!owner&&active&&!!context&&!!drafts&&profileDayKey(new Date(),zone)===today;
 const rawKey=JSON.stringify([owner,today,zone,revision,active,context?.ready,context?.weekReady,context?.laterRevision,context?.tasks.map(t=>[t.id,t.occurrence_date,t.status,t.duration_min,t.schedule_time,t.scheduled_at]),context?.protectedTimes,context?.cards.map(c=>[c.id,!!c.completed,!!c.archived,c.studyPlan?.sessions.map(s=>[s.id,s.day,s.minutes,s.complete,s.onAgenda,s.plannedTime,s.reminderTime])]),context?.privateReminders.map(r=>[r.starts_at,r.ends_at])]);
 // Reopening identical text after a discard starts a new review. A previous
 // advisory can never stand in for the user's new confirmation.
 const incarnation=useRef({rawKey,number:0});
 if(incarnation.current.rawKey!==rawKey)incarnation.current={rawKey,number:incarnation.current.number+1};
 const key=rawKey+'#'+incarnation.current.number;
 const live=useRef({key,enabled,owner,today,zone,context,drafts});live.current={key,enabled,owner,today,zone,context,drafts};
 const pending=useRef<{key:string;controller:AbortController}|null>(null),mounted=useRef(true);
 const [state,setState]=useState<{key:string;report:PlanAdviceReport;at:number}|null>(null),[pendingKey,setPendingKey]=useState<string|null>(null),[failure,setFailure]=useState<string|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pending.current?.controller.abort();pending.current=null;};},[]);
 useEffect(()=>{
  setFailure(null);
  // Keep only the current draft's evidence. No stale result displayed.
  if(pending.current?.key!==key){pending.current?.controller.abort();pending.current=null;setPendingKey(null);}
 },[key]);
 const fresh=state?.key===key&&enabled&&Date.now()>=state.at&&Date.now()-state.at<=validityMs?state:null;
 const report=fresh?.report??null;
 const localLong=enabled&&drafts?drafts.filter(row=>row.minutes!==null&&row.minutes>480).map(row=>({title:row.title,minutes:row.minutes!})):[];
 const current=(startKey:string)=>mounted.current&&live.current.key===startKey&&live.current.enabled&&profileDayKey(new Date(),live.current.zone)===live.current.today;
 async function check(mode:'explicit'|'automatic'='explicit'):Promise<PlanAdviceReport|null>{
  const start=live.current;
  if(!start.enabled||!start.drafts||!start.owner||!start.context||pending.current)return null;
  const {key:startKey,owner:uid,today:day,zone:tz,drafts:rows,context:ctx}=start;const controller=new AbortController();
  const run={key:startKey,controller};pending.current=run;setPendingKey(startKey);setFailure(null);setState(null);
  const exact=()=>current(startKey)&&pending.current===run;
  const local=(verified=false,progress?:ProgressHistory|null,past?:Map<string,SavedTaskResult|null>,verifiedLater?:LaterAdvicePlan[])=>reviewTaskPlan({drafts:rows,today:day,zone:tz,now:new Date(),tasks:ctx.tasks,verifiedPlan:verified?{protectedTimes:ctx.protectedTimes,cards:ctx.cards,privateReminders:ctx.privateReminders}:undefined,verifiedWeek:verified&&!!ctx.weekReady,verifiedLater,progress,past});
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   const load=async():Promise<PlanAdviceReport|null>=>{
    if(!ctx.ready||!supabase)return local();
    const client=supabase,before=await client.auth.getSession();
    if(!exact()||controller.signal.aborted)return null;
    if(before.error||before.data.session?.user.id!==uid)return null;
    const args={expected_owner:uid,expected_today:day,expected_zone:tz},pastRange=planAdvicePastRange(day);
    const includesToday=rows.some(row=>row.day===day);
    // An acknowledged daily comparison does not need another cloud read
    // on each automatic Add. A deliberate Check plan still refreshes it.
    const paced=mode==='automatic'&&includesToday&&await planAdviceAlreadyAcknowledged(uid,day);
    if(!exact()||controller.signal.aborted)return null;
    const unique=new Map(rows.filter(row=>row.minutes!==null).map(row=>[planAdviceTitleKey(row),row]));
    const history=(async()=>{if(!includesToday||paced)return null;try{const r=await client.rpc('progress_history_snapshot',{...args,window_days:14}).abortSignal(controller.signal);return r.error?null:parseProgressHistory(r.data,uid,day,tz,14);}catch{return null;}})();
    const past=Promise.all([...unique].map(async([name,row])=>{
     try{const r=await client.rpc('chat_saved_task_lookup',{...args,p_title:row.title,start_day:pastRange.start,end_day:pastRange.end}).abortSignal(controller.signal);
      return [name,r.error?null:parseSavedTaskLookup(r.data,uid,day,tz,{title:row.title,...pastRange})] as const;
     }catch{return [name,null] as const;}
    }));
    const laterDates=ctx.laterPrivate?[...new Set(rows.map(row=>row.day))].filter(d=>{
     const offset=laterAgendaOffset(day,d);return offset!==null&&(offset>=9||ctx.weekReady);
    }):[];
    const savedLater=Promise.all(laterDates.map(async target=>{
     const range=planAdviceLaterRange(day,target);if(!range)return null;
     try{
      const result=await client.rpc('later_agenda_snapshot',{...args,start_day:range.start,end_day:range.end,after_day:null,after_id:null}).abortSignal(controller.signal);
      if(result.error)return null;
      const page=parseLaterAgendaPage(result.data,uid,day,tz,range,null);
      const tasks=page?planAdviceLaterTasks(page,range):null;
      return tasks?{day:target,tasks}:null;
     }catch{return null;}
    }));
    const verified=rows.some(row=>row.day===day||ctx.weekReady&&weeklyOverviewContainsDate(day,row.day)||laterDates.includes(row.day))&&ctx.verify?ctx.verify().catch(()=>false):Promise.resolve(false);
    const [progress,pastRows,waking,laterRows]=await Promise.all([history,past,verified,savedLater]);
    const later:LaterAdvicePlan[]=[];
    const resolved=laterRows.filter(row=>row!==null);
    if(waking&&resolved.length&&ctx.laterPrivate&&exact()&&!controller.signal.aborted){
     // The read-only server query contains only date bounds. The exact
     // private reminder points are obtained locally after the date read;
     // a changed private store or unavailable point leaves that day unchecked.
     const points=await ctx.laterPrivate(resolved.map(row=>row.day)).catch(()=>null);
     if(!exact()||controller.signal.aborted)return null;
     for(const row of resolved){const privateReminders=points?.get(row.day);if(privateReminders)later.push({...row,privateReminders});}
    }
    const after=await client.auth.getSession();
    if(!exact()||controller.signal.aborted||after.error||after.data.session?.user.id!==uid)return null;
    const result=local(waking,progress,new Map(pastRows),later);
    if(paced)result.weekPaced=true;
    else if(mode==='automatic'&&result.notes.some(n=>n.kind==='heavy')){
      // Another document could have acknowledged while this check ran.
      const acknowledged=await planAdviceAlreadyAcknowledged(uid,day);
      if(!exact()||controller.signal.aborted)return null;
      if(acknowledged){result.notes=result.notes.filter(n=>n.kind!=='heavy');result.weekPaced=true;}
    }
    return result;
   };
   const timeout=new Promise<PlanAdviceReport|null>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(exact()?local():null);},lookupTimeoutMs)});
   const value=await Promise.race([load().catch(()=>exact()?local():null),timeout]);
   if(!exact())return null;
   if(!value){setFailure('The saved account or calendar changed. Check the draft again. Nothing was added.');return null;}
   setState({key:startKey,report:value,at:Date.now()});return value;
  }finally{
   if(timer)clearTimeout(timer);controller.abort();if(pending.current===run){pending.current=null;if(mounted.current)setPendingKey(null);}
  }
 }
 async function beforeSave(){
  if(!enabled)return true;
  if(!current(key)||pending.current)return false;
  if(fresh){
   // An explicit Keep acknowledges the daily advisory, not the task's
   // success. Cancellation/closing never writes this receipt. Other advice
   // remains eligible on every draft, and explicit checks may still show C3.
   if(fresh.report.notes.some(n=>n.kind==='heavy')&&owner){
    const run={key,controller:new AbortController()};pending.current=run;setPendingKey(key);
    const liveGuard=()=>current(key)&&pending.current===run,writeGuard=()=>liveGuard()&&!run.controller.signal.aborted;
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
     const write=async()=>{
      const auth=await supabase?.auth.getSession();
      if(!writeGuard()||!auth||auth.error||auth.data.session?.user.id!==owner)return 'invalid' as const;
      // Storage loss is not a reason to prevent an ordinary confirmed save.
      await rememberPlanAdviceAcknowledgement(owner,today,writeGuard);
      return 'acknowledged' as const;
     };
     const timeout=new Promise<'timeout'>(resolve=>{timer=setTimeout(()=>{run.controller.abort();resolve('timeout');},1500)});
     const result=await Promise.race([write().catch(()=> 'unavailable' as const),timeout]);
     return result!=='invalid'&&liveGuard();
    }finally{if(timer)clearTimeout(timer);run.controller.abort();if(pending.current===run){pending.current=null;if(mounted.current)setPendingKey(null);}}
   }
   return true;
  }
  const reviewed=await check('automatic');
  return !!reviewed&&current(key)&&reviewed.notes.length===0;
 }
 return {enabled,report,localLong,checking:pendingKey===key,failure,check:()=>check('explicit'),beforeSave,keep:!!report?.notes.length};
}
export type TaskPlanAdvisor=ReturnType<typeof useTaskPlanAdvice>;
