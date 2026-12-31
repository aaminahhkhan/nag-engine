import {useCallback,useEffect,useRef,useState,type ComponentRef} from 'react';
import {Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {studySlotDay,profileDayKey,formatProjectDate,parseAgendaPlanSnapshot,previewAgendaBatch,sameAgendaBatchRows,
 decodeAgendaScheduleRequest,parseAgendaScheduleResult,agendaSchedulePlans,parseMultiAgendaPlanSnapshot,previewMultiAgendaBatch,previewMixedDay,previewMixedWeek,inspectAgendaOpenTime,inspectAgendaConflicts,inspectWeeklyAgendaConflicts,type WeeklyAgendaConflictReview,type AgendaConflictReview,selectVerifiedOpenTime,type OpenTimeGap,uniqueWallTimeDate,verifyChatAgendaWindowSeed,type ChatAgendaWindowSeed,type AgendaScheduleRequest,type AgendaDateWindow,type AgendaPlanPreview,type NamedStudyBlock,type ProjectCard,type MixedDayPriority,type MixedDayPreview,type StudySlotWindow,type AgendaOpenTime} from '@foundation/core';
import {supabase} from '../lib/supabase';
import storage from '../lib/accountStorage';
import BlueHourHeader from './BlueHourHeader';
import MixedDayReview,{MixedDayReviewActions} from './MixedDayReview';
import MixedWeekReview from './MixedWeekReview';
import WeeklyAgendaConflicts from './WeeklyAgendaConflicts';
import CompleteClashDetails from './CompleteClashDetails';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type SingleDayPlannerSeed={owner:string;today:string;zone:string;day:string;start:string;end:string;rest:number;priority?:MixedDayPriority};
type Props={owner:string;today:string;zone:string;now:Date;ready:boolean;blocks:NamedStudyBlock[];defaultRest:number;initialOffset?:number;initialSeed?:ChatAgendaWindowSeed;initialSingle?:SingleDayPlannerSeed;initialMixed?:boolean;initialAvailability?:boolean;initialWeeklyConflicts?:boolean;cards?:ProjectCard[];privateBlocks?:NamedStudyBlock[];mixedWindowReady?:boolean;onKeepMixedWindow?:(seed:SingleDayPlannerSeed,priority:MixedDayPriority)=>Promise<boolean>;onKeepMixedWindows?:(seeds:readonly SingleDayPlannerSeed[],priority:MixedDayPriority,guard:()=>boolean)=>Promise<boolean>;onStudyReview?:(seed:SingleDayPlannerSeed,window:StudySlotWindow,returnToTasks:boolean)=>void;
 verify:()=>Promise<boolean>;onSaved:()=>void;onReload:()=>void;onBack:(day?:string,openAgenda?:boolean)=>void;onOpenConflictDate?:(day:string)=>void;backLabel?:string};
const retryKey=(owner:string)=>'@lifequest/agenda-schedule-retry/v1/'+owner;
const errorMessage='Couldn’t confirm the schedule. Check the saved request before trying again.';
const shortClock=(text:string,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(text));

export default function AgendaBatchPlannerScreen(props:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const key=retryKey(props.owner),current=useRef(props);current.current=props;
 const [offset,setOffset]=useState(Math.min(6,Math.max(0,props.initialOffset??0))),[start,setStart]=useState(''),[end,setEnd]=useState('');
 const [rest,setRest]=useState(String(Math.min(120,Math.max(0,Math.round(props.defaultRest)||0))));
 const [openingNotice,setOpeningNotice]=useState(''),[selectedOpening,setSelectedOpening]=useState<string|null>(null);
 const [availabilityOnly,setAvailabilityOnly]=useState(!!props.initialAvailability),[openTime,setOpenTime]=useState<{result:AgendaOpenTime;signature:string;cardsSignature:string}|null>(null),[openDetail,setOpenDetail]=useState(false),[gapLimit,setGapLimit]=useState(6);
 const [conflictReview,setConflictReview]=useState<{result:AgendaConflictReview;signature:string;cardsSignature:string;verifiedAtMs:number}|null>(null);
 const [weeklyMode,setWeeklyMode]=useState(!!props.initialWeeklyConflicts);
 const [weeklyConflictReview,setWeeklyConflictReview]=useState<{result:WeeklyAgendaConflictReview;signature:string;cardsSignature:string;verifiedAtMs:number}|null>(null);
 const [mixedPriority,setMixedPriority]=useState<MixedDayPriority|null>(props.initialMixed?'study':null);
 const [mixedPlan,setMixedPlan]=useState<MixedDayPreview|null>(null),[nextStudy,setNextStudy]=useState<{seed:SingleDayPlannerSeed;window:StudySlotWindow}|null>(null);
 const [mixedWeek,setMixedWeek]=useState<{plans:MixedDayPreview[];windows:AgendaDateWindow[];priority:MixedDayPriority;signature:string;localSignature:string;verifiedAt:number;saved:boolean}|null>(null);
 const [multi,setMulti]=useState(false),[dates,setDates]=useState<number[]>([]),[separate,setSeparate]=useState(false);
 const [dateWindows,setDateWindows]=useState<Record<number,{start:string;end:string;rest:string}>>({});
 const [preview,setPreview]=useState<AgendaPlanPreview[]|null>(null),[selected,setSelected]=useState<string[]>([]);
 useEffect(()=>{if(!mixedPlan&&!mixedWeek)return;const f=requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:false}));return()=>cancelAnimationFrame(f);},[mixedPlan,mixedWeek]);
 const [pending,setPending]=useState<AgendaScheduleRequest|null>(null),[pendingChecked,setPendingChecked]=useState(false);
 const [lastSaved,setLastSaved]=useState<AgendaScheduleRequest|null>(null);
 const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [damaged,setDamaged]=useState(false),[confirmDiscard,setConfirmDiscard]=useState(false),[seedProblem,setSeedProblem]=useState(false);
 const ref=useRef({bytes:null as string|null,request:null as AgendaScheduleRequest|null,loaded:false,damaged:false});
 const generation=useRef(0),mounted=useRef(false),lock=useRef(false);
 const alive=(g:number)=>mounted.current&&generation.current===g;
 const day=studySlotDay(props.today,offset)??props.today;
 const dayLabel=(n:number)=>n===0?'Today':n===1?'Tomorrow':formatProjectDate(studySlotDay(props.today,n)??props.today);
 const shortDay=(n:number)=>new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date((studySlotDay(props.today,n)??props.today)+'T00:00Z'));
 const rowCount=(req:AgendaScheduleRequest)=>agendaSchedulePlans(req).reduce((n,p)=>n+p.rows.length,0);
 const firstDay=(req:AgendaScheduleRequest)=>agendaSchedulePlans(req)[0].day;
 const savedNotice=(req:AgendaScheduleRequest)=>rowCount(req)+' task time'+(rowCount(req)===1?'':'s')+' saved together.';
 const selectedDays=preview?.filter(p=>p.plan.rows.some(r=>selected.includes(r.id))).length??0;
 const focusedReview=!!conflictReview||!!openTime||!!mixedPlan||!!mixedWeek||!!preview?.some(p=>p.plan.rows.length>0);
 const openingStart=openTime?uniqueWallTimeDate(openTime.result.day,openTime.result.window.start,props.zone):null;
 const openStale=!!openTime&&(!props.ready||openTime.result.zone!==props.zone||profileDayKey(new Date(openTime.result.checkedAt),props.zone)!==props.today||openTime.signature!==JSON.stringify(props.blocks)||openTime.cardsSignature!==JSON.stringify(props.cards??[])||props.today!==profileDayKey(props.now,props.zone)||!openingStart||openingStart.getTime()<=props.now.getTime()||props.now.getTime()-Date.parse(openTime.result.checkedAt)>5*60000);
 const conflictStale=!!conflictReview&&(!props.ready||conflictReview.result.zone!==props.zone||profileDayKey(new Date(conflictReview.result.checkedAt),props.zone)!==props.today||props.today!==profileDayKey(props.now,props.zone)||conflictReview.signature!==JSON.stringify(props.blocks)||conflictReview.cardsSignature!==JSON.stringify(props.cards??[])||Date.now()<conflictReview.verifiedAtMs||Date.now()-conflictReview.verifiedAtMs>5*60000);
 const weeklyConflictStale=!!weeklyConflictReview&&(!props.ready||weeklyConflictReview.result.owner!==props.owner||
  weeklyConflictReview.result.today!==props.today||weeklyConflictReview.result.zone!==props.zone||profileDayKey(props.now,props.zone)!==props.today||
  weeklyConflictReview.signature!==JSON.stringify(props.blocks)||weeklyConflictReview.cardsSignature!==JSON.stringify(props.cards??[])||
  Date.now()<weeklyConflictReview.verifiedAtMs||Date.now()-weeklyConflictReview.verifiedAtMs>5*60000);
 const uncertainOpenings=!!openTime?.result.needsDetails.length;
 const chosenOpening=openTime?.result.gaps.find(g=>g.startAt===selectedOpening);
 const clearReview=()=>{setConflictReview(null);setWeeklyConflictReview(null);setOpenTime(null);setSelectedOpening(null);setOpenDetail(false);setGapLimit(6);setMixedPlan(null);setMixedWeek(null);setPreview(null);setSelected([]);setError('');setNotice('');};
 const invalidate=useCallback(()=>{
  ++generation.current;lock.current=false;ref.current.loaded=false;setLoaded(false);setPending(null);setPendingChecked(false);setConflictReview(null);setWeeklyConflictReview(null);setOpenTime(null);setSelectedOpening(null);setOpenDetail(false);setGapLimit(6);setPreview(null);setMixedPlan(null);setMixedWeek(null);setNextStudy(null);setSelected([]);setBusy(false);setDamaged(false);setConfirmDiscard(false);
  setError('This local schedule review changed in another window. Check the saved request again.');
 },[]);
 const checkOwner=async(owner:string,g:number)=>{
  const a=await supabase?.auth.getSession();
  if(!a||a.error||a.data.session?.user.id!==owner||current.current.owner!==owner||!alive(g))throw Error('Account changed');
 };
 const readExact=async(g:number)=>{
  const bytes=await storage.getItem(key);if(!alive(g))throw Error('Review changed');
  if(ref.current.loaded&&bytes!==ref.current.bytes){invalidate();throw Error('Review changed');}
  if(!ref.current.loaded){
   ref.current={bytes,request:null,loaded:true,damaged:false};
   try{ref.current.request=decodeAgendaScheduleRequest(bytes,props.owner);}catch{ref.current.damaged=true;setDamaged(true);setError('The local retry record is unreadable. Existing saved Agenda times have not been changed.');}
   setPending(ref.current.request);setLoaded(true);
  }
 };
 const persist=async(next:AgendaScheduleRequest|null,g:number)=>{
  const bytes=next?JSON.stringify(next):null,expected=ref.current.bytes;
  if(bytes===expected)return;
  const guard=()=>alive(g)&&current.current.owner===props.owner;
  const commit=()=>bytes===null?storage.compareAndRemoveItem(key,expected!,guard):storage.compareAndSetItem(key,expected,bytes,guard);
  const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
  if(!ok||!guard()){invalidate();throw Error('Review changed');}
  ref.current={bytes,request:next,loaded:true,damaged:false};setPending(next);setDamaged(false);
 };
 const checkStatus=async(g:number)=>{
  const req=ref.current.request;if(!req)return;
  await checkOwner(req.owner,g);
  const {data,error}=await supabase!.rpc('reviewed_agenda_schedule_status',{expected_owner:req.owner,p_request_id:req.id});
  await checkOwner(req.owner,g);
  const result=error?null:parseAgendaScheduleResult(data,req);
  if(result==='saved'){
   await persist(null,g);if(!alive(g))return;
   setLastSaved(req);setPreview(null);setSelected([]);setPendingChecked(false);setNotice(savedNotice(req));current.current.onSaved();
  }else if(result==='none'){setPendingChecked(true);setNotice('No saved receipt was found. You can review and retry the same request.');}
  else throw Error('Unverified receipt');
 };
 const load=useCallback(async()=>{
  if(lock.current||!mounted.current)return;
  const g=generation.current;lock.current=true;setBusy(true);setError('');setNotice('');setPendingChecked(false);
  try{await checkOwner(props.owner,g);await readExact(g);if(ref.current.request)await checkStatus(g);}
  catch{if(alive(g))setError(errorMessage);}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 },[key,props.owner,invalidate]);
 useEffect(()=>{
  mounted.current=true;++generation.current;lock.current=false;ref.current={bytes:null,request:null,loaded:false,damaged:false};
  setLoaded(false);setPending(null);setConflictReview(null);setWeeklyConflictReview(null);setOpenTime(null);setSelectedOpening(null);setOpenDetail(false);setGapLimit(6);setAvailabilityOnly(!!current.current.initialAvailability);setWeeklyMode(!!current.current.initialWeeklyConflicts);setOpeningNotice('');setPreview(null);setMixedPlan(null);setMixedWeek(null);setNextStudy(null);setSelected([]);setDamaged(false);setLastSaved(null);
  const c=current.current,restValue=String(Math.min(120,Math.max(0,Math.round(c.defaultRest)||0)));
  const seed=profileDayKey(c.now,c.zone)===c.today?verifyChatAgendaWindowSeed(c.initialSeed,c.owner,c.today,c.zone):null;
  const single=c.initialSingle,validSingle=single&&single.owner===c.owner&&single.today===c.today&&single.zone===c.zone&&profileDayKey(c.now,c.zone)===c.today&&Array.from({length:7},(_,n)=>studySlotDay(c.today,n)).includes(single.day);
  setSeedProblem(!!c.initialSeed&&!seed||!!single&&!validSingle);setStart(validSingle?single.start:'');setEnd(validSingle?single.end:'');setRest(validSingle?String(single.rest):restValue);
  setMixedPriority(c.initialMixed?(validSingle?single.priority??'study':'study'):null);
  if(validSingle)setOffset(Array.from({length:7},(_,n)=>studySlotDay(c.today,n)).indexOf(single.day));
  const options=Array.from({length:7},(_,n)=>studySlotDay(c.today,n));
  if(seed){
   setMulti(true);setSeparate(true);setDates(seed.map(row=>options.indexOf(row.day)));
   setDateWindows(Object.fromEntries(seed.map(row=>[options.indexOf(row.day),{start:row.window.start,end:row.window.end,rest:restValue}])));
  }else{setMulti(false);setSeparate(false);setDates([]);setDateWindows({});}
  void load();return()=>{mounted.current=false;++generation.current;lock.current=false;};
 },[load]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const other=(e:StorageEvent)=>{if(e.key===key||e.key===null)invalidate();};window.addEventListener('storage',other);return()=>window.removeEventListener('storage',other);
 },[key,invalidate]);
 const previousCalendar=useRef(props.today+'/'+props.zone);
 useEffect(()=>{const key=props.today+'/'+props.zone;if(previousCalendar.current!==key){previousCalendar.current=key;setConflictReview(null);setWeeklyConflictReview(null);setOpenTime(null);setSelectedOpening(null);setOpenDetail(false);setGapLimit(6);setPreview(null);setMixedPlan(null);setMixedWeek(null);setNextStudy(null);setSelected([]);setConfirmDiscard(false);setOffset(0);setStart('');setEnd('');setOpeningNotice('');setDates([]);setDateWindows({});setMulti(false);setSeparate(false);setSeedProblem(true);}},[props.today,props.zone]);
 const freshInput=async(target:string,g:number)=>{
  const origin=current.current;
  if(!supabase||!origin.ready||!await origin.verify()||!alive(g))throw Error('Planning data not ready');
  await checkOwner(origin.owner,g);
  const {data,error}=await supabase.rpc('reviewed_agenda_plan_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_today:origin.today,target_day:target});
  const fresh=current.current;
  if(error||fresh.owner!==origin.owner||fresh.today!==origin.today||fresh.zone!==origin.zone||!fresh.ready||!await fresh.verify()||!alive(g))throw Error('Calendar changed');
  await checkOwner(origin.owner,g);
  const localSignature=JSON.stringify(fresh.blocks);
  if(current.current.today!==fresh.today||current.current.zone!==fresh.zone||!current.current.ready||JSON.stringify(current.current.blocks)!==localSignature||JSON.stringify(current.current.cards??[])!==JSON.stringify(fresh.cards??[]))throw Error('Changed local plan');
  const snapshot=parseAgendaPlanSnapshot(data,origin.owner,origin.today,target,origin.zone);
  if(!snapshot)throw Error('Unverified plan snapshot');
  const checkedNow=new Date(Math.max(fresh.now.getTime(),Date.now()));
  return {snapshot,fresh,checkedNow,localSignature};
 };
 const freshPlan=async(target:string,window:{start:string;end:string;rest:number},g:number,priority?:MixedDayPriority)=>{
  const {snapshot,fresh,checkedNow,localSignature}=await freshInput(target,g);
  if(priority){
   if(!fresh.cards||!fresh.privateBlocks||!fresh.onStudyReview)throw Error('Mixed plan unavailable');
   const mixed=previewMixedDay(snapshot,fresh.cards,fresh.privateBlocks,checkedNow,window,priority);
   if('error'in mixed)return {...mixed,localSignature};
   return {...mixed.task,mixed,localSignature};
  }
  return {...previewAgendaBatch(snapshot,checkedNow,window,fresh.blocks),localSignature};
 };
 const freshSnapshots=async(targetDays:string[],g:number)=>{
  const origin=current.current;
  if(!supabase||!origin.ready||!await origin.verify()||!alive(g))throw Error('Planning data not ready');
  await checkOwner(origin.owner,g);
  const {data,error}=await supabase.rpc('reviewed_multi_agenda_plan_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_today:origin.today,target_days:targetDays});
  const fresh=current.current;
  if(error||fresh.owner!==origin.owner||fresh.today!==origin.today||fresh.zone!==origin.zone||!fresh.ready||!await fresh.verify()||!alive(g))throw Error('Calendar changed');
  await checkOwner(origin.owner,g);
  const localSignature=JSON.stringify(fresh.blocks);
  if(current.current.today!==fresh.today||current.current.zone!==fresh.zone||!current.current.ready||JSON.stringify(current.current.blocks)!==localSignature||JSON.stringify(current.current.cards??[])!==JSON.stringify(fresh.cards??[]))throw Error('Changed local plan');
  const snapshots=parseMultiAgendaPlanSnapshot(data,origin.owner,origin.today,targetDays,origin.zone);
  if(!snapshots)throw Error('Unverified multi-day plan snapshot');
  return {snapshots,fresh,checkedNow:new Date(Math.max(fresh.now.getTime(),Date.now())),localSignature};
 };
 const freshMulti=async(windows:AgendaDateWindow[],g:number)=>{
  const {snapshots,fresh,checkedNow,localSignature}=await freshSnapshots(windows.map(w=>w.day),g);
  return {result:previewMultiAgendaBatch(snapshots,checkedNow,windows,fresh.blocks),localSignature};
 };
 const mixedSources=(p:Props)=>JSON.stringify([p.owner,p.today,p.zone,p.blocks,p.cards??[],p.privateBlocks??[]]);
 const freshMixedWeek=async(windows:AgendaDateWindow[],priority:MixedDayPriority,g:number)=>{
  const {snapshots,fresh,checkedNow}=await freshSnapshots(windows.map(w=>w.day),g);
  if(!fresh.cards||!fresh.privateBlocks||!fresh.onKeepMixedWindows)throw Error('Mixed dates unavailable');
  const localSignature=mixedSources(fresh);
  const result=previewMixedWeek(snapshots,fresh.cards,fresh.privateBlocks,checkedNow,windows,priority);
  // The verified read instant can advance. Compare the exact source rows,
  // not an incidental read timestamp, as well as the actual proposed times.
  const signature=JSON.stringify([snapshots.map(({at,...source})=>source),localSignature,result]);
  return {result,signature,localSignature};
 };
 const review=async()=>{
  if(lock.current||pending||damaged||!loaded||!props.ready||seedProblem)return;
  if(multi&&dates.length<2){setError('Choose at least two dates.');return;}
  const chosen=multi?dates:[offset];
  const windows:AgendaDateWindow[]=[];
  for(const n of chosen){
   const w=multi&&separate?(dateWindows[n]??{start,end,rest}):{start,end,rest};
   if(!/^\d{1,3}$/.test(w.rest.trim())||Number(w.rest)>120){setError('Enter 0–120 minutes of rest'+(multi?' for '+dayLabel(n):'')+'.');return;}
   windows.push({day:studySlotDay(props.today,n)??props.today,start:w.start.trim(),end:w.end.trim(),rest:Number(w.rest)});
  }
  const g=generation.current;lock.current=true;Keyboard.dismiss();setBusy(true);setLastSaved(null);clearReview();
  try{
   await readExact(g);
   if(multi&&mixedPriority){
    const checked=await freshMixedWeek(windows,mixedPriority,g);
    if(!alive(g))return;
    if('error'in checked.result){setError((checked.result.day?formatProjectDate(checked.result.day)+': ':'')+checked.result.error);return;}
    setMixedWeek({plans:checked.result,windows,priority:mixedPriority,signature:checked.signature,localSignature:checked.localSignature,verifiedAt:Date.now(),saved:false});return;
   }
   const result=multi?(await freshMulti(windows,g)).result:await freshPlan(day,windows[0],g,mixedPriority??undefined);
   if(!alive(g))return;
   if('error'in result){setError(('day'in result&&result.day?formatProjectDate(result.day as string)+': ':'')+result.error);return;}
   const groups=Array.isArray(result)?result:[result];
   setPreview(groups);setSelected(groups.flatMap(p=>p.plan.rows.map(r=>r.id)));
   if(!Array.isArray(result)&&'mixed'in result)setMixedPlan(result.mixed as MixedDayPreview);
  }
  catch{if(alive(g))setError('Couldn’t verify the tasks and private commitments. Nothing was scheduled. Refresh and try again.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const inspect=async()=>{
  if(lock.current||pending||damaged||!loaded||!props.ready||multi||seedProblem)return;
  if(!/^\d{1,3}$/.test(rest.trim())||Number(rest)>120){setError('Enter 0–120 minutes of rest.');return;}
  const g=generation.current;lock.current=true;Keyboard.dismiss();setBusy(true);setLastSaved(null);clearReview();
  try{
   await readExact(g);
   const {snapshot,fresh,checkedNow,localSignature}=await freshInput(day,g);
   const result=inspectAgendaOpenTime(snapshot,checkedNow,{start:start.trim(),end:end.trim(),rest:Number(rest)},fresh.blocks,fresh.cards);
   if(!alive(g))return;
   if('error'in result){setError(result.error);return;}
   setOpenTime({result,signature:localSignature,cardsSignature:JSON.stringify(fresh.cards??[])});setSelectedOpening(null);setOpenDetail(false);
   requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:false}));
  }catch{if(alive(g))setError('Couldn’t verify the saved calendar. No open time was inferred. Reload planning data and try again.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const inspectConflicts=async()=>{
  if(lock.current||pending||damaged||!loaded||!props.ready||multi||seedProblem)return;
  const g=generation.current;lock.current=true;Keyboard.dismiss();setBusy(true);setLastSaved(null);clearReview();
  try{
   await readExact(g);
   const {snapshot,fresh,checkedNow,localSignature}=await freshInput(day,g);
   if(snapshot.day===snapshot.today&&fresh.cards?.some(c=>c.focusSession?.endAtMs!==null&&(c.focusSession?.endAtMs??0)>checkedNow.getTime())){setError("Finish or pause your open focus session before checking today’s saved times.");return;}
   const result=inspectAgendaConflicts(snapshot,checkedNow,fresh.blocks);
   if(!alive(g))return;
   if('error'in result){setError(result.error);return;}
   setConflictReview({result,signature:localSignature,cardsSignature:JSON.stringify(fresh.cards??[]),verifiedAtMs:Date.now()});
   requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:false}));
  }catch{if(alive(g))setError('Couldn’t verify the saved calendar. No conclusion about overlaps was made. Reload planning data and try again.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const inspectWeeklyConflicts=async()=>{
  if(lock.current||pending||damaged||!loaded||!props.ready||seedProblem||!weeklyMode)return;
  const g=generation.current;lock.current=true;Keyboard.dismiss();setBusy(true);setLastSaved(null);clearReview();
  try{
   await readExact(g);
   const targetDays=Array.from({length:7},(_,i)=>studySlotDay(props.today,i)??'');
   const {snapshots,fresh,checkedNow,localSignature}=await freshSnapshots(targetDays,g);
   const result=inspectWeeklyAgendaConflicts(snapshots,checkedNow,fresh.blocks,fresh.cards);
   if(!alive(g))return;
   if('error'in result){setError(result.error);return;}
   setWeeklyConflictReview({result,signature:localSignature,cardsSignature:JSON.stringify(fresh.cards??[]),verifiedAtMs:Date.now()});
   requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:false}));
  }catch{if(alive(g))setError('Couldn’t verify all seven saved dates. No conclusion about overlaps was made. Reload planning data and try again.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const openWeeklyConflictDate=async(target:string)=>{
  if(!weeklyConflictReview||weeklyConflictStale||lock.current||pending||damaged||!props.ready||!weeklyConflictReview.result.days.some(d=>d.day===target))return;
  const previous=weeklyConflictReview,g=generation.current,origin=current.current;
  lock.current=true;setBusy(true);setError('');
  try{
   await readExact(g);await checkOwner(origin.owner,g);
   if(!await origin.verify()||!alive(g))throw Error('Changed calendar');
   const fresh=current.current;
   if(!fresh.ready||fresh.owner!==previous.result.owner||fresh.today!==previous.result.today||fresh.zone!==previous.result.zone||
     profileDayKey(new Date(),fresh.zone)!==fresh.today||JSON.stringify(fresh.blocks)!==previous.signature||JSON.stringify(fresh.cards??[])!==previous.cardsSignature||
     Date.now()<previous.verifiedAtMs||Date.now()-previous.verifiedAtMs>5*60000)throw Error('Changed review');
   if(fresh.onOpenConflictDate)fresh.onOpenConflictDate(target);else fresh.onBack(target,true);
  }catch{if(alive(g)){setWeeklyConflictReview(null);setError('Saved data changed. Check the seven dates again before opening Agenda.');}}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const useOpening=async(gap:OpenTimeGap)=>{
  if(!openTime||openStale||uncertainOpenings||lock.current||pending||damaged||!loaded||!props.ready)return;
  const previous=openTime.result,g=generation.current;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   await readExact(g);
   const {snapshot,fresh,checkedNow,localSignature}=await freshInput(previous.day,g);
   const result=inspectAgendaOpenTime(snapshot,checkedNow,previous.window,fresh.blocks,fresh.cards);
   if(!alive(g))return;
   const window='error'in result?null:selectVerifiedOpenTime(previous,gap,result,checkedNow);
   if(!window||'error'in result){
    if('error'in result){clearReview();setError(result.error);}
    else{setOpenTime({result,signature:localSignature,cardsSignature:JSON.stringify(fresh.cards??[])});setSelectedOpening(null);setOpenDetail(false);setGapLimit(6);setError('This opening changed. Choose from the refreshed calendar; nothing was scheduled.');}
    return;
   }
   clearReview();setAvailabilityOnly(false);setMixedPriority(null);setMulti(false);setSeparate(false);
   setStart(window.start);setEnd(window.end);setRest('0');
   setOpeningNotice('Chosen opening: '+window.start+'–'+window.end+'. Your earlier rest and commitments stay where they are. Review tasks, study, or leave it free.');
   requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:false}));
  }catch{if(alive(g)){clearReview();setError('Couldn’t confirm that opening again. Nothing was scheduled. Check the latest calendar.');}}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const submit=async(retry=false)=>{
  if(lock.current||!loaded||damaged||!props.ready)return;
  const g=generation.current;lock.current=true;setBusy(true);setError('');setNotice('');setConfirmDiscard(false);
  try{
   await checkOwner(props.owner,g);await readExact(g);
   let req=ref.current.request;
   if(retry){
    if(!req||!pendingChecked)throw Error('Check pending request');
    if(req.today!==current.current.today||req.zone!==current.current.zone)throw Error('Calendar changed');
   }else{
    if(req||!preview||mixedPlan?.priority==='study')throw Error('Check existing review');
    const plans=preview.map(p=>({...p.plan,rows:p.plan.rows.filter(r=>selected.includes(r.id))})).filter(p=>p.rows.length);
    if(!plans.length)throw Error('Select tasks');
    // A multi-date availability review may leave just one date selected.
    // Use the existing single-day receipt and validation, never invent a second date.
    req=plans.length>1?{version:2,owner:props.owner,id:Crypto.randomUUID(),zone:props.zone,today:props.today,plans:plans.map(plan=>({request_id:Crypto.randomUUID(),plan}))}:
     {version:1,owner:props.owner,id:Crypto.randomUUID(),zone:props.zone,today:props.today,plan:plans[0]};
   }
   const plans=agendaSchedulePlans(req);
   let approvedBlocks:string;
   let same:boolean;
   if(req.version===2){
    const fresh=await freshMulti(plans.map(p=>({day:p.day,start:p.start,end:p.end,rest:p.rest})),g);
    const results=fresh.result;
    same=Array.isArray(results)&&results.length===plans.length&&plans.every((p,i)=>p.day===results[i].plan.day&&sameAgendaBatchRows(p.rows,results[i].plan.rows));
    approvedBlocks=fresh.localSignature;
   }else{
    const fresh=await freshPlan(req.plan.day,{start:req.plan.start,end:req.plan.end,rest:req.plan.rest},g);
    same=!('error'in fresh)&&sameAgendaBatchRows(req.plan.rows,fresh.plan.rows);
    approvedBlocks=fresh.localSignature;
   }
   if(!same){
    setError('The exact reviewed times no longer fit. No new times were saved. Check the current Agenda and review again.');setPreview(null);setMixedPlan(null);setMixedWeek(null);setSelected([]);return;
   }
   if(!retry&&mixedPlan?.priority==='tasks'&&req.version===1&&current.current.onKeepMixedWindow){
    const p=req.plan;
    if(!await current.current.onKeepMixedWindow({owner:req.owner,today:req.today,zone:req.zone,day:p.day,start:p.start,end:p.end,rest:p.rest},'tasks')){
     setError('Couldn’t keep the planning window. Nothing was scheduled. Reload saved windows in Agenda and try again.');return;
    }
    if(!alive(g))return;
   }
   if(!ref.current.request)await persist(req,g);
   // The exact review is persisted before the network call. Recheck local
   // private plans and auth after persistence; no private interval is sent.
   if(!current.current.ready||!await current.current.verify()||current.current.today!==req.today||current.current.zone!==req.zone||JSON.stringify(current.current.blocks)!==approvedBlocks||!alive(g))throw Error('Changed local plan');
   await checkOwner(req.owner,g);if(current.current.today!==req.today||current.current.zone!==req.zone||!current.current.ready||JSON.stringify(current.current.blocks)!==approvedBlocks)throw Error('Changed local plan');setPendingChecked(false);
   const common={expected_owner:req.owner,expected_zone:req.zone,expected_today:req.today,p_request_id:req.id};
   const {data,error}=req.version===2?await supabase!.rpc('save_reviewed_multi_agenda_schedule',{...common,p_plans:req.plans}):
    await supabase!.rpc('save_reviewed_agenda_schedule',{...common,p_plan:req.plan});
   await checkOwner(req.owner,g);
   const result=error?null:parseAgendaScheduleResult(data,req);
   if(result==='saved'){
    await persist(null,g);
    if(mixedPlan?.priority==='tasks'&&req.version===1)setNextStudy({seed:{owner:req.owner,today:req.today,zone:req.zone,day:req.plan.day,start:req.plan.start,end:req.plan.end,rest:req.plan.rest},window:mixedPlan.studyWindow});
    setLastSaved(req);setPreview(null);setMixedPlan(null);setMixedWeek(null);setSelected([]);setNotice(savedNotice(req));current.current.onSaved();
   }else if(result==='changed'){
    await persist(null,g);setPreview(null);setMixedPlan(null);setMixedWeek(null);setSelected([]);setError('The server found a changed task or conflict. No times in this batch were saved. Review the latest plan.');current.current.onSaved();
   }else throw Error('Unconfirmed save');
  }catch{if(alive(g)){setError(errorMessage);setPreview(null);setMixedPlan(null);setMixedWeek(null);setSelected([]);}}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const keepMixed=async(openStudy=false)=>{
  if(lock.current||!loaded||pending||damaged||!props.ready||!mixedPlan||!props.onKeepMixedWindow)return;
  const g=generation.current,plan=mixedPlan,p=plan.task.plan;
  const seed={owner:props.owner,today:props.today,zone:props.zone,day:p.day,start:p.start,end:p.end,rest:p.rest,priority:plan.priority};
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   await checkOwner(seed.owner,g);await readExact(g);
   if(!await current.current.onKeepMixedWindow?.(seed,plan.priority)||!alive(g)){if(alive(g))setError('Couldn’t keep this planning window. Nothing was scheduled. Reload saved windows in Agenda and try again.');return;}
   if(openStudy){
    if(current.current.ready&&current.current.today===seed.today&&current.current.zone===seed.zone)current.current.onStudyReview?.(seed,plan.studyWindow,true);
    else setNotice('Window saved. Your calendar changed; continue from Agenda when ready.');
   }else setNotice('Planning window saved on this device. No times were scheduled. Continue from Agenda even after closing LifeQuest.');
  }catch{if(alive(g))setError('Couldn’t keep this planning window. Nothing was scheduled.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const weekStale=!!mixedWeek&&!mixedWeek.saved&&(!props.ready||mixedWeek.localSignature!==mixedSources(props)||profileDayKey(props.now,props.zone)!==props.today||Date.now()<mixedWeek.verifiedAt||Date.now()-mixedWeek.verifiedAt>5*60000);
 const keepWeek=async()=>{
  if(lock.current||!loaded||pending||damaged||!mixedWeek||mixedWeek.saved||weekStale||!props.ready||props.mixedWindowReady===false||!props.onKeepMixedWindows)return;
  const g=generation.current,plan=mixedWeek,origin=current.current;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   await readExact(g);
   const checked=await freshMixedWeek(plan.windows,plan.priority,g);
   const guard=()=>alive(g)&&current.current.ready&&mixedSources(current.current)===plan.localSignature&&profileDayKey(new Date(),origin.zone)===origin.today;
   if('error'in checked.result||checked.signature!==plan.signature||!guard()){
    if(alive(g)){clearReview();setError('Your saved calendar changed. Review the current dates again. Nothing was scheduled.');}return;
   }
   const seeds=plan.windows.map(w=>({...w,owner:origin.owner,today:origin.today,zone:origin.zone,priority:plan.priority}));
   if(!await current.current.onKeepMixedWindows?.(seeds,plan.priority,guard)||!alive(g)){
    if(alive(g))setError('Couldn’t keep these windows together. Check saved windows in Agenda (up to seven). Nothing was scheduled.');return;
   }
   setMixedWeek({...plan,saved:true});
  }catch{if(alive(g))setError('Couldn’t verify all planning windows. Nothing was scheduled. Review again.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const discard=async()=>{
  if(lock.current||!loaded||(!damaged&&!pendingChecked))return;
  const g=generation.current;lock.current=true;setBusy(true);setError('');
  try{await checkOwner(props.owner,g);await readExact(g);await persist(null,g);setPendingChecked(false);setConfirmDiscard(false);setPreview(null);setSelected([]);setNotice('Local review closed. No saved task time was removed.');current.current.onSaved();}
  catch{if(alive(g))setError('Couldn’t clear the exact local review. Nothing was removed from Agenda.');}
  finally{if(alive(g)){lock.current=false;setBusy(false);}}
 };
 const button=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled}} disabled={busy||disabled} onPress={onPress}
  style={({pressed})=>[styles.button,primary?buttons.primary:buttons.tile,(busy||disabled)&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const field=(label:string,value:string,change:(text:string)=>void,placeholder:string,len:number,visibleLabel=label)=><View style={styles.field}><Text style={styles.copy}>{visibleLabel}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={v=>{change(v);setOpeningNotice('');clearReview();}} maxLength={len} placeholder={placeholder} placeholderTextColor="#655875" editable={!busy} style={styles.input}/></View>;
 const timeRange=(a:string,b:string)=>shortClock(a,props.zone)+' – '+shortClock(b,props.zone);
 const conflictTime=(row:AgendaConflictReview['conflicts'][number]['first'],day:string)=>{
   const a=profileDayKey(new Date(row.startAt),props.zone),b=profileDayKey(new Date(row.endAt),props.zone);
   return (a&&a!==day?formatProjectDate(a)+' ': '')+shortClock(row.startAt,props.zone)+' – '+(b&&b!==day?formatProjectDate(b)+' ':'')+shortClock(row.endAt,props.zone);
 };
 const conflictSource=(row:AgendaConflictReview['conflicts'][number]['first'])=>row.source==='private'?'Private reminder minute':row.source==='protected'?'Protected time':row.source==='study'?'Study':row.source==='routine'?'Routine':'Task';

 const showPlan=(request:AgendaScheduleRequest,open=false)=>agendaSchedulePlans(request).map(p=><View key={p.day} style={styles.group}>
  <Text style={styles.copy}>{formatProjectDate(p.day)} · {request.zone}{open?'. Confirmed by the server for this account.':''}</Text>
  {p.rows.map(r=><Text key={r.id} style={styles.copy}>{r.title} · {r.time} · {r.minutes} min</Text>)}
  {open&&button(request.version===1?'View Agenda':'View Agenda for '+formatProjectDate(p.day),()=>props.onBack(p.day,true),false,!nextStudy)}
 </View>);
 const toggleMulti=()=>{
  setOpeningNotice('');
  if(mixedPriority&&multi&&dates.length){
   const n=dates[0],w=separate?dateWindows[n]:{start,end,rest};
   setOffset(n);if(w){setStart(w.start);setEnd(w.end);setRest(w.rest);}
  }
  setMulti(v=>!v);if(!multi&&dates.length===0)setDates([offset]);clearReview();
 };
 const toggleDate=(n:number)=>{setSeedProblem(false);setDates(v=>v.includes(n)?v.filter(x=>x!==n):[...v,n].sort((a,b)=>a-b));if(separate)setDateWindows(v=>v[n]?v:{...v,[n]:{start,end,rest}});clearReview();};
 const updateWindow=(n:number,key:'start'|'end'|'rest',value:string)=>setDateWindows(v=>({...v,[n]:{...(v[n]??{start,end,rest}),[key]:value}}));
 return <View style={styles.root} testID="agenda-batch-planner">
  <BlueHourHeader title={weeklyMode?"Weekly clashes":conflictReview?"Time overlaps":availabilityOnly||openTime?"Check open time":openingNotice?"Plan this opening":mixedPriority?(multi?"Plan your days":"Plan your day"):"Plan several tasks"} back={{label:props.backLabel??'Agenda',onPress:()=>props.onBack(lastSaved?firstDay(lastSaved):day),disabled:busy}}/>
  {seedProblem&&<View style={styles.staleCalendar} testID="planning-calendar-reselect"><Text style={styles.staleCalendarText} accessibilityRole="alert" accessibilityLiveRegion="polite">The profile day, time zone or account changed. Choose your task dates again; nothing was scheduled.</Text>{!multi&&button('Use '+formatProjectDate(day),()=>{Keyboard.dismiss();setSeedProblem(false);clearReview();},!props.ready,true)}</View>}
  <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {!weeklyMode&&!focusedReview&&!pending&&!lastSaved&&!openingNotice&&<View style={styles.hero}><Text style={styles.eyebrow}>A PLAN WITH X</Text><Text accessibilityRole="header" style={styles.title}>{availabilityOnly?"See the gaps in your saved day.":"A little structure, not a packed day."}</Text>
    <Text style={styles.light}>{availabilityOnly?"Choose the hours you want to check. X will show only time not reserved by saved commitments, with spacing and your rest. Nothing is scheduled.":mixedPriority?"Choose your free hours for tasks and study. Existing commitments and rest stay where they are.": "Choose a day or several dates and free windows. Existing appointments, private reminders and rest stay where they are. Select the task times you want, then save them together. Nothing is checked off or rewarded."}</Text></View>}
   {!!error&&<Text style={styles.alert} accessibilityLiveRegion="polite">{error}</Text>}
   {!!notice&&!(mixedPlan&&notice.startsWith('Planning window saved on this device.'))&&<Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text>}
   {!props.ready&&!lastSaved&&<View style={styles.panel}>{button('Reload planning data',()=>{clearReview();props.onReload();})}<Text style={styles.copy}>Recheck saved Agenda, study and private plans without sending a schedule.</Text></View>}
   {!!lastSaved&&<View style={styles.panel} testID="agenda-batch-saved">
     <Text accessibilityRole="header" style={styles.heading}>Saved task times</Text>
     {showPlan(lastSaved,true)}
     {nextStudy&&props.onStudyReview&&button('Review study in this window',()=>{if(!nextStudy||nextStudy.seed.owner!==props.owner||nextStudy.seed.today!==props.today||nextStudy.seed.zone!==props.zone||!props.ready)return;props.onStudyReview?.(nextStudy.seed,nextStudy.window,false);},!props.ready,true)}
     {button('Review more tasks',()=>{const index=Array.from({length:7},(_,i)=>studySlotDay(props.today,i)).indexOf(firstDay(lastSaved));setOffset(Math.max(0,index));setStart('');setEnd('');setMulti(false);setDates([]);setDateWindows({});setSeparate(false);setLastSaved(null);setNextStudy(null);clearReview();})}
   </View>}
   {!loaded&&<View style={styles.panel}>{button('Check saved schedule request',()=>void load())}</View>}
   {loaded&&(pending||damaged)&&<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>{damaged?'Unreadable local retry record':'Saved exact schedule review'}</Text>
    {!!pending&&showPlan(pending)}
    {button('Check saved schedule request',()=>void load())}
    {!!pending&&pendingChecked&&button('Retry exact schedule',()=>void submit(true),!props.ready||pending.today!==props.today||pending.zone!==props.zone,true)}
    {(damaged||pendingChecked)&&(!confirmDiscard?button('Close local retry copy',()=>setConfirmDiscard(true)):<><Text style={styles.copy}>This only closes the local retry pointer. If a save already reached Agenda, those times stay. Check Agenda before reviewing new times.</Text>{button('Keep retry copy',()=>setConfirmDiscard(false))}{button('Confirm closing local copy',()=>void discard())}</>)}
   </View>}
   {loaded&&!pending&&!damaged&&!lastSaved&&!focusedReview&&!weeklyMode&&<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>Your available time</Text>
    {!!openingNotice&&<Text style={styles.notice} accessibilityLiveRegion="polite">{openingNotice}</Text>}
    {!availabilityOnly&&props.onStudyReview&&button(mixedPriority?'Plan only tasks':'Plan tasks + study',()=>{setMixedPriority(mixedPriority?null:'study');if(!props.onKeepMixedWindows)setMulti(false);clearReview();},false,false)}
    {!availabilityOnly&&(mixedPriority?<View style={styles.group}><Text style={styles.heading}>Which comes first?</Text><Text style={styles.copy}>{multi?'The same starting priority is used for each date. Keep the windows together, then review individual dates.':'Save one type of work, then review the other around it.'}</Text><View style={styles.row}>{(['study','tasks'] as const).map(priority=><Pressable key={priority} accessibilityRole="radio" accessibilityLabel={priority==='study'?'Study first':'Tasks first'} accessibilityState={{checked:mixedPriority===priority,disabled:busy}} aria-checked={mixedPriority===priority} disabled={busy} onPress={()=>{setMixedPriority(priority);clearReview();}} style={[styles.dateTile,mixedPriority===priority&&styles.selected]}><Text style={styles.dateLabel}>{mixedPriority===priority?'✓ ':'○ '}{priority==='study'?'Study first':'Tasks first'}</Text></Pressable>)}</View>{!openingNotice&&props.onKeepMixedWindows&&button(multi?'Plan one date instead':'Plan several dates',toggleMulti,false,false)}</View>:!openingNotice&&button(multi?'Plan one date instead':'Plan several dates',toggleMulti,false,multi))}
    {!multi?<>{!openingNotice&&<View style={styles.row}>{button('Previous day',()=>{setOffset(n=>n-1);setSeedProblem(false);setOpeningNotice('');clearReview();},offset===0)}{button('Next day',()=>{setOffset(n=>n+1);setSeedProblem(false);setOpeningNotice('');clearReview();},offset===6)}</View>}
    <Text accessibilityLiveRegion="polite" style={styles.heading}>{offset<2?dayLabel(offset)+' · ':''}{formatProjectDate(day)}</Text></>:
    <><Text style={styles.copy}>{mixedPriority?'Choose 2–7 dates. Tasks and study remain on their original dates.':'Choose 2–7 dates. Tasks stay on their original dates.'}</Text>
    <View style={styles.row}>{Array.from({length:7},(_,n)=><Pressable key={n} accessibilityRole="checkbox" accessibilityLabel={(mixedPriority?'Plan tasks and study on ':'Plan tasks on ')+formatProjectDate(studySlotDay(props.today,n)??props.today)} accessibilityState={{checked:dates.includes(n),disabled:busy}} aria-checked={dates.includes(n)} disabled={busy} onPress={()=>toggleDate(n)} style={[styles.dateTile,dates.includes(n)&&styles.selected]}>
     <Text style={styles.dateLabel}>{dates.includes(n)?'✓':'○'} {n<2?dayLabel(n):shortDay(n)}</Text>{n<2&&<Text style={styles.dateHint}>{shortDay(n)}</Text>}</Pressable>)}</View>
    <Text style={styles.copy}>{dates.length} dates selected</Text>
    {button(separate?'Use one shared window':'Use different hours by date',()=>{if(!separate)setDateWindows(v=>({...v,...Object.fromEntries(dates.map(n=>[n,v[n]??{start,end,rest}]))}));setSeparate(v=>!v);clearReview();})}</>}
    <Text style={styles.copy}>Profile timezone: {props.zone} · 24-hour clock</Text>
    {availabilityOnly&&!multi&&!openingNotice&&<View style={styles.overlapEntry}>
       <Text style={styles.copy}>Check saved times for overlaps without choosing a work window.</Text>
       {button('Review time overlaps',()=>void inspectConflicts(),!props.ready||seedProblem)}
       {button('Review next seven days',()=>{clearReview();setWeeklyMode(true);},!props.ready||seedProblem)}
    </View>}
    {multi&&separate?dates.map(n=>{const w=dateWindows[n]??{start,end,rest},label=formatProjectDate(studySlotDay(props.today,n)??props.today);return <View key={n} style={styles.group}><Text style={styles.heading}>{label}</Text><View style={styles.row}>{field('Window start for '+label,w.start,v=>updateWindow(n,'start',v),'16:30',5,'From')}{field('Window end for '+label,w.end,v=>updateWindow(n,'end',v),'19:00',5,'Until')}</View>{field('Rest minutes for '+label,w.rest,v=>updateWindow(n,'rest',v),'0',3,'Rest minutes at start')}</View>;}):<>
    <View style={styles.row}>{field('Window start',start,setStart,'16:30',5)}{field('Window end',end,setEnd,'19:00',5)}</View>
    {field('Rest minutes at start',rest,setRest,'0',3)}</>}
    {availabilityOnly?button('Check unassigned time',()=>void inspect(),!props.ready||seedProblem,true):<>
     {button(mixedPriority?(multi?'Review tasks and study by date':'Review tasks and study'):'Review available task times',()=>void review(),!props.ready||seedProblem||multi&&dates.length<2,true)}
     {!multi&&!openingNotice&&button('Check unassigned time',()=>void inspect(),!props.ready||seedProblem)}
     {!!openingNotice&&button('Leave opening free',()=>{setOpeningNotice('');clearReview();props.onBack(day,false);})}
    </>}
    {!props.ready&&<Text style={styles.copy}>Wait until Agenda and private plans are available. No schedule is sent while they are unverified.</Text>}
   </View>}
   {loaded&&!pending&&!damaged&&!lastSaved&&weeklyMode&&<WeeklyAgendaConflicts review={weeklyConflictReview?.result??null} stale={weeklyConflictStale} busy={busy} ready={props.ready&&!seedProblem} zone={props.zone} today={props.today} check={()=>void inspectWeeklyConflicts()} back={()=>{setWeeklyMode(false);clearReview();}} openDate={target=>void openWeeklyConflictDate(target)}/>}
   {conflictReview&&!pending&&<View style={styles.panel} testID="agenda-conflict-review">
    <Text accessibilityRole="header" style={styles.heading}>Saved time overlaps</Text>
    <Text style={styles.copy}>{formatProjectDate(conflictReview.result.day)} · {conflictReview.result.zone} · remaining timed commitments only</Text>
    {conflictStale?<Text accessibilityRole="alert" style={styles.alert}>Saved data or calendar changed. Check again before relying on these times.</Text>:<>
     <View style={[styles.availabilitySummary,(conflictReview.result.pairCount>0||conflictReview.result.needsDetails.length>0)&&styles.availabilityUnknown]}>
      <Text accessibilityRole="header" style={[styles.availabilityCount,(conflictReview.result.pairCount>0||conflictReview.result.needsDetails.length>0)&&styles.availabilityUnknownInk]}>{conflictReview.result.pairCount?conflictReview.result.pairCount+' overlapping '+(conflictReview.result.pairCount===1?'pair':'pairs'):conflictReview.result.needsDetails.length?'Cannot rule out overlaps':'No known overlaps'}</Text>
      <Text style={styles.copy}>{conflictReview.result.timedCount} timed commitment{conflictReview.result.timedCount===1?'':'s'} checked. Some overlaps may be intentional. Nothing is moved.</Text>
     </View>
     {conflictReview.result.pairCount<=conflictReview.result.conflicts.length&&conflictReview.result.conflicts.map(pair=><View key={JSON.stringify([pair.first.id,pair.second.id])} style={styles.conflictPair}>
      <Text style={styles.conflictClock}>{timeRange(pair.startAt,pair.endAt)}{profileDayKey(new Date(pair.endAt),props.zone)!==conflictReview.result.day?' next day':''} · same time</Text>
      <Text style={styles.heading}>{pair.first.title}</Text>
      <Text style={styles.copy}>{conflictSource(pair.first)} · {conflictTime(pair.first,conflictReview.result.day)}</Text>
      <Text style={styles.heading}>{pair.second.title}</Text>
      <Text style={styles.copy}>{conflictSource(pair.second)} · {conflictTime(pair.second,conflictReview.result.day)}</Text>
     </View>)}
     {conflictReview.result.pairCount>conflictReview.result.conflicts.length&&<CompleteClashDetails key={conflictReview.verifiedAtMs+'pairs'} review={conflictReview.result} mode="pairs"/>}
     {conflictReview.result.needsDetails.length>10?<CompleteClashDetails key={conflictReview.verifiedAtMs+'missing'} review={conflictReview.result} mode="missing"/>:conflictReview.result.needsDetails.length>0&&<View style={styles.group}><Text accessibilityRole="header" style={styles.heading}>Missing time or length</Text><Text style={styles.copy}>I can’t check these exactly. Other overlaps may exist.</Text>{conflictReview.result.needsDetails.slice(0,10).map(row=><Text key={row.id} style={styles.copy}>{row.title}</Text>)}{conflictReview.result.needsDetails.length>10&&<Text style={styles.copy}>And {conflictReview.result.needsDetails.length-10} more.</Text>}</View>}
     <Text style={styles.copy}>Date-only and untimed work are not time conflicts. Private reminder minutes are not treatment duration or evidence that you took anything. Checked at {shortClock(conflictReview.result.checkedAt,props.zone)}.</Text>
     {props.onOpenConflictDate?button('Open saved date in Agenda',()=>props.onOpenConflictDate?.(conflictReview.result.day),!props.ready,true):button('Open Agenda',()=>props.onBack(conflictReview.result.day,true),!props.ready,true)}
    </>}
    {button('Check overlaps again',()=>void inspectConflicts(),!props.ready)}
    {button('Back to time review',clearReview)}
   </View>}
   {openTime&&!pending&&<View style={styles.panel} testID="agenda-open-time">
     <Text accessibilityRole="header" style={styles.heading}>Open time in your saved day</Text>
     <Text style={styles.copy}>{formatProjectDate(openTime.result.day)} · {openTime.result.window.start}–{openTime.result.window.end} · {openTime.result.zone}</Text>
     {openStale?<Text accessibilityRole="alert" style={styles.alert}>Your planning data changed. Check again before relying on these openings.</Text>:<>
       <View style={[styles.availabilitySummary,uncertainOpenings&&styles.availabilityUnknown]}>
        <Text accessibilityRole="header" style={[styles.availabilityCount,uncertainOpenings&&styles.availabilityUnknownInk]}>{openTime.result.needsDetails.length?'Could not confirm open time':openTime.result.totalMinutes+' min unassigned'}</Text>
        <Text style={styles.copy}>{openTime.result.window.rest} min rest reserved · {openTime.result.spacingMinutes} min spacing around commitments. Only reflects your saved plans.</Text>
       </View>
       {openTime.result.needsDetails.length>0?<View style={styles.group}><Text style={styles.heading}>Check missing times or durations</Text><Text style={styles.copy}>These saved commitments may occupy the window. X won’t guess.</Text>{openTime.result.needsDetails.slice(0,10).map((title,i)=><Text key={i} style={styles.copy}>{title}</Text>)}{openTime.result.needsDetails.length>10&&<Text style={styles.copy}>+ {openTime.result.needsDetails.length-10} more</Text>}</View>:openTime.result.gaps.length?openTime.result.gaps.slice(0,gapLimit).map(gap=><Pressable key={gap.startAt} accessibilityRole="radio" accessibilityLabel={'Choose opening '+timeRange(gap.startAt,gap.endAt)+' · '+gap.minutes+' min'} accessibilityState={{checked:selectedOpening===gap.startAt,disabled:busy}} aria-checked={selectedOpening===gap.startAt} disabled={busy} onPress={()=>setSelectedOpening(v=>v===gap.startAt?null:gap.startAt)} style={({pressed})=>[styles.openGap,selectedOpening===gap.startAt&&styles.openGapSelected,pressed&&buttons.pressed]}><View style={styles.openGapInfo}><Text style={styles.heading}>{timeRange(gap.startAt,gap.endAt)}</Text><Text style={styles.copy}>{gap.minutes} min · leave it open or choose what to do</Text></View><Text accessibilityElementsHidden importantForAccessibility="no" style={styles.openRadio}>{selectedOpening===gap.startAt?'✓':'○'}</Text></Pressable>):<Text style={styles.copy}>No gap remains in this window. Try different hours, or leave your day as it is.</Text>}
         {openTime.result.gaps.length>gapLimit&&button('Show more openings',()=>setGapLimit(n=>n+6))}
       {!!chosenOpening&&!uncertainOpenings&&button('Review work in selected opening',()=>void useOpening(chosenOpening),!props.ready,true)}
       <Text style={styles.copy}>Also unassigned: {openTime.result.untimed} saved untimed task{openTime.result.untimed===1?'':'s'} · {openTime.result.untimedStudy} saved untimed study session{openTime.result.untimedStudy===1?'':'s'}. Date-only deadlines and unrecorded commitments aren't included.</Text>
       {button(openDetail?'Hide saved commitments':'See saved commitments',()=>setOpenDetail(v=>!v))}
       {openDetail&&<View style={styles.group}>{openTime.result.fixed.length?openTime.result.fixed.slice(0,15).map(x=><Text key={x.id} style={styles.copy}>{x.title} · {timeRange(x.startAt,x.endAt)}</Text>):<Text style={styles.copy}>No timed saved commitments in this window.</Text>}{openTime.result.fixed.length>15&&<Text style={styles.copy}>+ {openTime.result.fixed.length-15} more</Text>}</View>}
       <Text style={styles.copy}>Checked at {shortClock(openTime.result.checkedAt,props.zone)}. Nothing saved or scheduled; check again if your day changes.</Text>
     </>}
     {button('Check again',()=>void inspect(),!props.ready)}
   </View>}
   {mixedPlan&&!pending&&<><MixedDayReview plan={mixedPlan} zone={props.zone} selected={selected} onToggle={id=>setSelected(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])} busy={busy} ready={props.ready}/>{props.onKeepMixedWindow&&<View style={styles.panel}><Text style={styles.copy}>Reviewing either type also keeps these free hours on this device. No suggested times are kept as a schedule until you confirm.</Text>{props.mixedWindowReady===false&&<Text style={styles.alert}>Saved windows are unavailable. Return to Agenda to reload or review the unreadable copy.</Text>}{button('Keep this window for later',()=>void keepMixed(),!props.ready||props.mixedWindowReady===false)}{notice.startsWith('Planning window saved on this device.')&&<Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text>}</View>}</>}
   {mixedWeek&&!pending&&<MixedWeekReview plans={mixedWeek.plans} zone={props.zone} busy={busy} ready={!weekStale&&props.mixedWindowReady!==false} saved={mixedWeek.saved}/>}
   {!!preview&&!pending&&!mixedPlan&&!mixedWeek&&<View style={styles.panel} testID="agenda-batch-review">
    <Text accessibilityRole="header" style={styles.heading}>Review your suggested times</Text>
    <View style={styles.summary}><Text style={styles.summaryText}>{selected.length} selected · {selectedDays} {selectedDays===1?'date':'dates'}</Text><Text style={styles.summaryCopy}>Nothing saved yet. Ten-minute task gaps are preserved. Up to eight tasks per date.</Text></View>
    {preview.map(group=><View key={group.plan.day} style={styles.group}>
    <Text style={styles.heading}>{formatProjectDate(group.plan.day)}</Text>
    <Text style={styles.copy}>{group.plan.start} – {group.plan.end} · {group.plan.rest} min rest</Text>
    {group.plan.rows.map(r=><Pressable key={r.id} accessibilityRole="checkbox" accessibilityLabel={'Select suggested time for '+r.title+' · '+timeRange(r.at,r.end_at)+' · '+r.minutes+' min'} accessibilityState={{checked:selected.includes(r.id),disabled:busy}} aria-checked={selected.includes(r.id)} disabled={busy}
      onPress={()=>setSelected(v=>v.includes(r.id)?v.filter(id=>id!==r.id):[...v,r.id])} style={[styles.task,selected.includes(r.id)?styles.taskSelected:styles.taskUnselected]}>
       <Text style={[styles.heading,selected.includes(r.id)?styles.taskSelectedInk:styles.taskUnselectedInk]}>{selected.includes(r.id)?'✓':'○'} {r.title}</Text><Text style={[styles.copy,selected.includes(r.id)?styles.taskSelectedInk:styles.taskUnselectedInk]}>{timeRange(r.at,r.end_at)} · {r.minutes} min</Text></Pressable>)}
    {!group.plan.rows.length&&<Text style={styles.copy}>No untimed one-off task fits this window. Leave it free or choose another window.</Text>}
    {group.notScheduled>0&&<Text style={styles.copy}>{group.notScheduled} other task{group.notScheduled===1?'':'s'} left unchanged.</Text>}
    {!!group.needsDetails.length&&<Text style={styles.copy}>Needs a time or duration: {group.needsDetails.slice(0,5).join(', ')}{group.needsDetails.length>5?' and more':''}. X will not guess.</Text>}
    {!!group.fixed.length&&<><Text style={styles.heading}>Existing commitments stay fixed</Text>{group.fixed.slice(0,10).map(b=><Text key={b.id} style={styles.copy}>{b.title} · {timeRange(b.startAt,b.endAt)}</Text>)}{group.fixed.length>10&&<Text style={styles.copy}>And {group.fixed.length-10} more fixed commitments.</Text>}</>}
    {!!group.overlaps.length&&<Text style={styles.copy}>Some existing commitments already overlap. New times avoid both.</Text>}
    </View>)}
    {multi&&selectedDays===1&&<Text style={styles.copy}>Only this selected date will be saved. Other dates stay unchanged.</Text>}
    {!props.ready&&<Text style={styles.alert} accessibilityLiveRegion="polite">Planning data changed. Reload planning data above, then review again before saving.</Text>}
    {button('Save '+selected.length+' selected task time'+(selected.length===1?'':'s'),()=>void submit(false),!selected.length||!props.ready,true)}
    <View style={styles.reviewTools}>{focusedReview&&button('Edit availability',clearReview)}{button('Cancel review',clearReview)}</View>
   </View>}
  </ScrollView>
  {openTime&&!pending&&<View style={styles.availabilityFooter} testID="agenda-open-time-actions"><View style={styles.availabilityHalf}>{button('Change hours',clearReview)}</View><View style={styles.availabilityHalf}>{button(openStale||uncertainOpenings?'Leave unchanged':'Keep time free',()=>{clearReview();props.onBack(day,false);},false,true)}</View></View>}
  {mixedWeek&&!pending&&<View style={styles.weekFooter} testID="mixed-week-actions">
    {mixedWeek.saved?button('Open saved windows in Agenda',()=>props.onBack(undefined,true),false,true):<>
      {button('Keep '+mixedWeek.windows.length+' planning windows',()=>void keepWeek(),weekStale||props.mixedWindowReady===false,true)}
      <View style={styles.availabilityFooterRow}><View style={styles.availabilityHalf}>{button('Edit windows',clearReview)}</View><View style={styles.availabilityHalf}>{button('Cancel review',()=>{clearReview();setNotice('Nothing changed. Keep your time free.');})}</View></View>
    </>}
   </View>}
  {mixedPlan&&!pending&&<MixedDayReviewActions plan={mixedPlan} selected={selected} busy={busy} ready={props.ready&&props.mixedWindowReady!==false} onSaveTasks={()=>void submit(false)} onStudy={()=>{if(props.onKeepMixedWindow){void keepMixed(true);return;}if(!props.ready||!mixedPlan)return;const p=mixedPlan.task.plan;props.onStudyReview?.({owner:props.owner,today:props.today,zone:props.zone,day:p.day,start:p.start,end:p.end,rest:p.rest},mixedPlan.studyWindow,true);}} onEdit={()=>{if(mixedPlan.priority==='study'&&!mixedPlan.study.length)setMixedPriority(null);clearReview();}} onCancel={()=>{clearReview();setNotice('Nothing changed. Keep your time free.');}}/>}
 </View>;
}
const base=StyleSheet.create({root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:12,paddingBottom:28},hero:{gap:8,padding:14,backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12},eyebrow:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1},title:{color:blue.cream,fontSize:21,lineHeight:27,fontWeight:'800'},light:{color:blue.cream,fontSize:14,lineHeight:20},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:10},heading:{fontSize:16,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.secondary},row:{flexDirection:'row',flexWrap:'wrap',gap:8},field:{flex:1,minWidth:86,gap:4},input:{borderRadius:7,borderColor:'#9995b2',borderWidth:1,minHeight:44,paddingHorizontal:8,backgroundColor:'#f7f3ff',color:'#32294A'},button:{minHeight:44,paddingHorizontal:10,paddingVertical:7,justifyContent:'center',alignItems:'center',flexShrink:1},disabled:{opacity:.55},reviewTools:{flexDirection:'row',gap:8,justifyContent:'space-between',flexWrap:'wrap'},summary:{padding:10,gap:5,borderRadius:8,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},summaryText:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},summaryCopy:{fontSize:14,lineHeight:20,color:semantic.plan.ink},task:{padding:10,gap:4,borderRadius:8,borderWidth:2,minHeight:56},taskSelected:{borderColor:semantic.care.ink,backgroundColor:semantic.care.surface},taskSelectedInk:{color:semantic.care.ink},taskUnselected:{borderColor:semantic.muted.border,backgroundColor:semantic.muted.surface},taskUnselectedInk:{color:semantic.muted.ink},group:{gap:8,padding:9,borderWidth:1,borderColor:blue.paperBorder,borderRadius:9},dateTile:{minHeight:48,width:'47%',padding:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,flexGrow:1,justifyContent:'center'},dateLabel:{fontSize:14,lineHeight:18,fontWeight:'800',color:blue.ink},dateHint:{fontSize:12,lineHeight:16,color:blue.secondary},selected:{borderColor:'#6B5C95',backgroundColor:'#f1eafc'},staleCalendar:{padding:9,gap:5,backgroundColor:semantic.pending.surface,borderBottomWidth:1,borderBottomColor:semantic.pending.border},staleCalendarText:{color:semantic.pending.ink,fontWeight:'700',fontSize:14,lineHeight:19},alert:{backgroundColor:'#f4dadd',color:'#782d37',padding:10,borderRadius:8,fontSize:14,lineHeight:20},weekFooter:{padding:10,gap:8,backgroundColor:blue.night,borderTopWidth:1,borderTopColor:blue.tileBorder},availabilityFooterRow:{flexDirection:'row',gap:8},availabilityFooter:{padding:10,gap:8,flexDirection:'row',backgroundColor:blue.night,borderTopWidth:1,borderTopColor:blue.tileBorder},availabilityHalf:{flex:1,minWidth:0},availabilitySummary:{padding:12,borderRadius:9,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,gap:5},availabilityUnknown:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},overlapEntry:{gap:5,padding:9,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8},conflictPair:{gap:3,padding:10,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderLeftWidth:4,borderLeftColor:semantic.pending.ink,borderRadius:8},conflictClock:{fontSize:14,lineHeight:19,fontWeight:'800',color:semantic.pending.ink},availabilityUnknownInk:{color:semantic.pending.ink},availabilityCount:{fontSize:21,lineHeight:26,fontWeight:'800',color:semantic.care.ink},openGap:{padding:10,gap:8,minHeight:56,flexDirection:'row',alignItems:'center',borderRadius:9,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:2},openGapInfo:{flex:1,minWidth:0,gap:4},openGapSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink},openRadio:{fontSize:20,fontWeight:'800',color:semantic.care.ink},notice:{backgroundColor:'#E5E9D4',color:'#34462b',padding:10,borderRadius:8,fontSize:14,lineHeight:20}});
