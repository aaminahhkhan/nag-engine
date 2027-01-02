import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {calculatedTomorrowPrayerReceipt,laterPrayerChoice,makeTomorrowPrayerReceipt,prayerLocationSignature,profileDayKey,readTomorrowPrayerReceipt,reviewedTomorrowPrayerPlan,reviewedTomorrowSaved,tomorrowPrayerDay,type TomorrowPrayerContext,type TomorrowPrayerReceipt} from '@foundation/core';
import storage from './accountStorage';
import {supabase} from './supabase';

type Input=TomorrowPrayerContext&{ready:boolean;enabled:boolean;selection:boolean|null};
type Opened={key:string;raw:string|null};
type Candidate={scope:string;receipt:TomorrowPrayerReceipt;base:string|null};
const columns='id,user_id,prayer,occurrence_date,window_start,window_end,status';
const parse=(raw:string|null)=>{try{return raw===null?null:JSON.parse(raw);}catch{return undefined;}};
const normalized=(v?:string|null)=>v?.slice(0,5)??'';
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

/** Device-local explicit review, not an automatic forecast. Only the review
 * button can invoke the provider. Reload/confirmation recheck canonical rows
 * and the exact saved profile without obtaining new calculated times. */
export function useTomorrowPrayerReview(input:Input){
 const key='@lifequest/tomorrow-prayer-alerts/v1/'+input.owner,day=tomorrowPrayerDay(input.today),signature=prayerLocationSignature(input.location);
 const available=input.ready&&input.enabled&&input.selection===true&&!!day&&!!laterPrayerChoice(input.location,day);
 const scope=JSON.stringify([input.owner,input.today,input.zone,signature,normalized(input.quietStart),normalized(input.quietEnd),available]);
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const [opened,setOpened]=useState<Opened|null>(null),[retry,setRetry]=useState(0),[loadFailed,setLoadFailed]=useState(false),[checked,setChecked]=useState<{key:string;ok:boolean}|null>(null);
 const [candidate,setCandidate]=useState<Candidate|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const serial=useRef(0),locked=useRef(false),storageGeneration=useRef(0);
 const loaded=opened?.key===key?opened:null;
 const parsed=parse(loaded?.raw??null);
 const storedReceipt=loaded?readTomorrowPrayerReceipt(parsed,input,new Date()):null;
 const receipt=available?storedReceipt:null;
 const receiptKey=receipt?JSON.stringify([scope,loaded?.raw]):'';
 const selectedCandidate=candidate?.scope===scope&&loaded?.raw===candidate.base?candidate:null;
 const checkCurrent=(s:string)=>scopeRef.current===s&&profileDayKey(new Date(),input.zone)===input.today;
 useEffect(()=>{
  const id=++storageGeneration.current;setOpened(null);setLoadFailed(false);setChecked(null);
  void storage.getItem(key).then(raw=>{if(storageGeneration.current===id)setOpened({key,raw});}).catch(()=>{if(storageGeneration.current===id)setLoadFailed(true);});
  return()=>{++storageGeneration.current;};
 },[key,retry]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(e:StorageEvent)=>{if(e.key===key||e.key===null){++storageGeneration.current;setOpened(null);setRetry(n=>n+1);}};
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[key]);
 useEffect(()=>{
  ++serial.current;locked.current=false;setBusy(false);setCandidate(null);setNotice('');setChecked(null);
  return()=>{++serial.current;locked.current=false;};
 },[scope]);
 const confirmProfile=async(live:()=>boolean)=>{
  const client=supabase;if(!client)throw Error('No signed-in client');
  const auth=await client.auth.getSession();
  if(!live()||auth.error||auth.data.session?.user.id!==input.owner)throw Error('Account changed');
  const profile=await client.from('profiles').select('user_id,timezone,prayer_location,nags_enabled,quiet_hours_start,quiet_hours_end').eq('user_id',input.owner).maybeSingle();
  if(!live()||profile.error||profile.data?.user_id!==input.owner||profile.data.timezone!==input.zone||profile.data.nags_enabled===false||
     prayerLocationSignature(profile.data.prayer_location)!==signature||normalized(profile.data.quiet_hours_start)!==normalized(input.quietStart)||normalized(profile.data.quiet_hours_end)!==normalized(input.quietEnd))throw Error('Calendar or reminder settings changed');
 };
 const readSaved=async(live:()=>boolean)=>{
  if(!supabase||!day)throw Error('No calendar');
  const rows=await supabase.from('prayer_occurrences').select(columns).eq('user_id',input.owner).eq('occurrence_date',day);
  if(!live()||rows.error)throw Error('Saved rows unavailable');
  const saved=reviewedTomorrowSaved(rows.data,input,new Date());
  if(saved.state==='incomplete')throw Error('Incomplete saved prayer day');
  return saved;
 };
 const recheck=async(r:TomorrowPrayerReceipt,live:()=>boolean)=>{
  await confirmProfile(live);const saved=await readSaved(live);await confirmProfile(live);
  if(r.source==='calculated'){if(saved.state!=='absent')throw Error('Saved timetable changed');}
  else if(saved.state!=='saved'||!same(saved.rows,r.rows))throw Error('Saved timetable changed');
 };
 useEffect(()=>{
  if(!receipt||!receiptKey)return;
  let liveFlag=true;const live=()=>liveFlag&&checkCurrent(scope);
  setChecked(null);
  void recheck(receipt,live).then(()=>{if(live())setChecked({key:receiptKey,ok:true});}).catch(()=>{if(live())setChecked({key:receiptKey,ok:false});});
  return()=>{liveFlag=false;};
 },[receiptKey]);
 const run=async(action:'review'|'confirm'|'remove')=>{
  if(!loaded||locked.current||action!=='remove'&&!available||action==='confirm'&&!selectedCandidate)return;
  const g=++serial.current;locked.current=true;setBusy(true);setNotice('');
  const live=()=>serial.current===g&&(action==='remove'?scopeRef.current===scope:checkCurrent(scope));
  const persist=async(raw:string)=>{
   const commit=()=>storage.compareAndSetItem(key,loaded.raw,raw,live);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!live())return false;
   if(!ok){setOpened(null);setRetry(n=>n+1);throw Error('Saved review changed');}
   setOpened({key,raw});return true;
  };
  try{
   if(action==='remove'){
    if(await persist('null')){setCandidate(null);setNotice('Tomorrow’s saved review was removed. Today’s prayer alert choices are unchanged.');}return;
   }
   if(action==='confirm'){
    const r=selectedCandidate!.receipt;if(reviewedTomorrowPrayerPlan(r,input,new Date()).state!=='ready')throw Error('Quiet settings or calendar changed');await recheck(r,live);
    if(await persist(JSON.stringify(r))){setCandidate(null);setNotice('Tomorrow’s reviewed starts saved on this device. Phone delivery is not confirmed.');}return;
   }
   setCandidate(null);
   await confirmProfile(live);let saved=await readSaved(live);await confirmProfile(live);
   let r:TomorrowPrayerReceipt|null;
   if(saved.state==='saved')r=makeTomorrowPrayerReceipt(input,'saved',saved.rows,new Date());
   else{
    if(!supabase||!day||!live())return;
    const reply=await supabase.functions.invoke('prayer-times',{body:{date:day,expected_owner:input.owner,expected_zone:input.zone,expected_today:input.today,future_preview:true,phone_preview:true,expected_location:input.location}});
    if(!live()||reply.error)throw Error('Calculated timetable unavailable');
    r=calculatedTomorrowPrayerReceipt(reply.data,input,new Date());
    if(!r)throw Error('Calculated timetable could not be verified');
    await confirmProfile(live);saved=await readSaved(live);await confirmProfile(live);
    if(saved.state==='saved')r=makeTomorrowPrayerReceipt(input,'saved',saved.rows,new Date());
   }
   if(!r)throw Error('Unverified timetable');
   if(live())setCandidate({scope,receipt:r,base:loaded.raw});
  }catch{
   if(live()){setCandidate(null);setNotice(action==='remove'?'Could not remove the saved review. Check again.':'Tomorrow’s prayer times or saved settings could not be verified. No new alerts were planned. Review again.');}
  }finally{if(serial.current===g){locked.current=false;setBusy(false);}}
 };
 const approved=receipt&&checked?.key===receiptKey&&checked.ok?receipt:null;
 const plan=approved?reviewedTomorrowPrayerPlan(approved,input,new Date()):null;
 const candidatePlan=selectedCandidate?reviewedTomorrowPrayerPlan(selectedCandidate.receipt,input,new Date()):null;
 return {day,zone:input.zone,ready:!!loaded||loadFailed,available,approved,plan,candidate:selectedCandidate?.receipt??null,candidatePlan,
   hasStored:!!loaded&&loaded.raw!==null&&loaded.raw!=='null',checking:!!receipt&&checked?.key!==receiptKey,invalidStored:!!loaded&&loaded.raw!==null&&loaded.raw!=='null'&&(!storedReceipt||!!receipt&&checked?.key===receiptKey&&!checked.ok),
   pausedStored:!!storedReceipt&&!available,loadFailed,busy,notice,review:()=>void run('review'),confirm:()=>void run('confirm'),remove:()=>void run('remove'),cancel:()=>{++serial.current;locked.current=false;setBusy(false);setCandidate(null);setNotice('');},reload:()=>setRetry(n=>n+1)};
}
