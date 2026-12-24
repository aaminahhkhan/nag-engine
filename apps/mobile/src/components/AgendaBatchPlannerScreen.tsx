import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {studySlotDay,profileDayKey,formatProjectDate,parseAgendaPlanSnapshot,previewAgendaBatch,sameAgendaBatchRows,
 decodeAgendaBatchRequest,parseAgendaBatchResult,type AgendaBatchRequest,type AgendaPlanPreview,type NamedStudyBlock} from '@foundation/core';
import {supabase} from '../lib/supabase';
import storage from '../lib/accountStorage';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={owner:string;today:string;zone:string;now:Date;ready:boolean;blocks:NamedStudyBlock[];defaultRest:number;initialOffset?:number;
 verify:()=>Promise<boolean>;onSaved:()=>void;onReload:()=>void;onBack:(day?:string,openAgenda?:boolean)=>void;backLabel?:string};
const retryKey=(owner:string)=>'@lifequest/agenda-schedule-retry/v1/'+owner;
const errorMessage='Couldn’t confirm the schedule. Check the saved request before trying again.';
const shortClock=(text:string,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(text));

export default function AgendaBatchPlannerScreen(props:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const key=retryKey(props.owner),current=useRef(props);current.current=props;
 const [offset,setOffset]=useState(Math.min(6,Math.max(0,props.initialOffset??0))),[start,setStart]=useState(''),[end,setEnd]=useState('');
 const [rest,setRest]=useState(String(Math.min(120,Math.max(0,Math.round(props.defaultRest)||0))));
 const [preview,setPreview]=useState<AgendaPlanPreview|null>(null),[selected,setSelected]=useState<string[]>([]);
 const [pending,setPending]=useState<AgendaBatchRequest|null>(null),[pendingChecked,setPendingChecked]=useState(false);
 const [lastSaved,setLastSaved]=useState<AgendaBatchRequest|null>(null);
 const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [damaged,setDamaged]=useState(false),[confirmDiscard,setConfirmDiscard]=useState(false);
 const ref=useRef({bytes:null as string|null,request:null as AgendaBatchRequest|null,loaded:false,damaged:false});
 const generation=useRef(0),mounted=useRef(false),lock=useRef(false);
 const alive=(g:number)=>mounted.current&&generation.current===g;
 const day=studySlotDay(props.today,offset)??props.today;
 const clearReview=()=>{setPreview(null);setSelected([]);setError('');setNotice('');};
 const invalidate=useCallback(()=>{
  ++generation.current;lock.current=false;ref.current.loaded=false;setLoaded(false);setPending(null);setPendingChecked(false);setPreview(null);setSelected([]);setBusy(false);setDamaged(false);setConfirmDiscard(false);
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
   try{ref.current.request=decodeAgendaBatchRequest(bytes,props.owner);}catch{ref.current.damaged=true;setDamaged(true);setError('The local retry record is unreadable. Existing saved Agenda times have not been changed.');}
   setPending(ref.current.request);setLoaded(true);
  }
 };
 const persist=async(next:AgendaBatchRequest|null,g:number)=>{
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
  const result=error?null:parseAgendaBatchResult(data,req);
  if(result==='saved'){
   await persist(null,g);if(!alive(g))return;
   setLastSaved(req);setPreview(null);setSelected([]);setPendingChecked(false);setNotice(req.plan.rows.length+' task time'+(req.plan.rows.length===1?'':'s')+' saved together.');current.current.onSaved();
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
 useEffect(()=>{mounted.current=true;++generation.current;lock.current=false;ref.current={bytes:null,request:null,loaded:false,damaged:false};setLoaded(false);setPending(null);setPreview(null);setSelected([]);setDamaged(false);void load();return()=>{mounted.current=false;++generation.current;lock.current=false;};},[load]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const other=(e:StorageEvent)=>{if(e.key===key||e.key===null)invalidate();};window.addEventListener('storage',other);return()=>window.removeEventListener('storage',other);
 },[key,invalidate]);
 const previousCalendar=useRef(props.today+'/'+props.zone);
 useEffect(()=>{const key=props.today+'/'+props.zone;if(previousCalendar.current!==key){previousCalendar.current=key;setPreview(null);setSelected([]);setConfirmDiscard(false);setOffset(0);}},[props.today,props.zone]);
 const freshPlan=async(target:string,window:{start:string;end:string;rest:number},g:number)=>{
  const origin=current.current;
  if(!supabase||!origin.ready||!await origin.verify()||!alive(g))throw Error('Planning data not ready');
  await checkOwner(origin.owner,g);
  const {data,error}=await supabase.rpc('reviewed_agenda_plan_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_today:origin.today,target_day:target});
  const fresh=current.current;
  if(error||fresh.owner!==origin.owner||fresh.today!==origin.today||fresh.zone!==origin.zone||!fresh.ready||!await fresh.verify()||!alive(g))throw Error('Calendar changed');
  await checkOwner(origin.owner,g);
  const localSignature=JSON.stringify(fresh.blocks);
  if(current.current.today!==fresh.today||current.current.zone!==fresh.zone||!current.current.ready||JSON.stringify(current.current.blocks)!==localSignature)throw Error('Changed local plan');
  const snapshot=parseAgendaPlanSnapshot(data,origin.owner,origin.today,target,origin.zone);
  if(!snapshot)throw Error('Unverified plan snapshot');
  return {...previewAgendaBatch(snapshot,new Date(Math.max(fresh.now.getTime(),Date.now())),window,fresh.blocks),localSignature};
 };
 const review=async()=>{
  if(lock.current||pending||damaged||!loaded||!props.ready)return;
  if(!/^\d{1,3}$/.test(rest.trim())||Number(rest)>120){setError('Enter 0–120 minutes of rest.');return;}
  const g=generation.current;lock.current=true;setBusy(true);setLastSaved(null);clearReview();
  try{await readExact(g);const result=await freshPlan(day,{start:start.trim(),end:end.trim(),rest:Number(rest)},g);
   if(!alive(g))return;if('error'in result)setError(result.error);else{setPreview(result);setSelected(result.plan.rows.map(r=>r.id));}}
  catch{if(alive(g))setError('Couldn’t verify the tasks and private commitments. Nothing was scheduled. Refresh and try again.');}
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
    if(req||!preview)throw Error('Check existing review');
    const rows=preview.plan.rows.filter(r=>selected.includes(r.id));if(!rows.length)throw Error('Select tasks');
    req={version:1,owner:props.owner,id:Crypto.randomUUID(),zone:props.zone,today:props.today,plan:{...preview.plan,rows}};
   }
   const target=req.plan.day;
   const fresh=await freshPlan(target,{start:req.plan.start,end:req.plan.end,rest:req.plan.rest},g);
   if('error'in fresh||!sameAgendaBatchRows(req.plan.rows,fresh.plan.rows)){
    setError('The exact reviewed times no longer fit. No new times were saved. Check the current Agenda and review again.');setPreview(null);setSelected([]);return;
   }
   const approvedBlocks=fresh.localSignature;
   if(!ref.current.request)await persist(req,g);
   // The exact review is persisted before the network call. Recheck local
   // private plans and auth after persistence; no private interval is sent.
   if(!current.current.ready||!await current.current.verify()||current.current.today!==req.today||current.current.zone!==req.zone||JSON.stringify(current.current.blocks)!==approvedBlocks||!alive(g))throw Error('Changed local plan');
   await checkOwner(req.owner,g);if(JSON.stringify(current.current.blocks)!==approvedBlocks)throw Error('Changed local plan');setPendingChecked(false);
   const {data,error}=await supabase!.rpc('save_reviewed_agenda_schedule',{expected_owner:req.owner,expected_zone:req.zone,expected_today:req.today,p_request_id:req.id,p_plan:req.plan});
   await checkOwner(req.owner,g);
   const result=error?null:parseAgendaBatchResult(data,req);
   if(result==='saved'){
    await persist(null,g);setLastSaved(req);setPreview(null);setSelected([]);setNotice(req.plan.rows.length+' task time'+(req.plan.rows.length===1?'':'s')+' saved together.');current.current.onSaved();
   }else if(result==='changed'){
    await persist(null,g);setPreview(null);setSelected([]);setError('The server found a changed task or conflict. No times in this batch were saved. Review the latest plan.');current.current.onSaved();
   }else throw Error('Unconfirmed save');
  }catch{if(alive(g))setError(errorMessage);}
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
 const field=(label:string,value:string,change:(text:string)=>void,placeholder:string,len:number)=><View style={styles.field}><Text style={styles.copy}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={v=>{change(v);clearReview();}} maxLength={len} placeholder={placeholder} placeholderTextColor="#655875" editable={!busy} style={styles.input}/></View>;
 const timeRange=(a:string,b:string)=>shortClock(a,props.zone)+' – '+shortClock(b,props.zone);
 return <View style={styles.root} testID="agenda-batch-planner">
  <BlueHourHeader title="Plan several tasks" back={{label:props.backLabel??'Agenda',onPress:()=>props.onBack(lastSaved?.plan.day??day),disabled:busy}}/>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.hero}><Text style={styles.eyebrow}>A PLAN WITH X</Text><Text accessibilityRole="header" style={styles.title}>A little structure, not a packed day.</Text>
    <Text style={styles.light}>Choose a day and a free window. Existing appointments, private reminders and rest stay where they are. Select the task times you want, then save them together. Nothing is checked off or rewarded.</Text></View>
   {!!error&&<Text style={styles.alert} accessibilityLiveRegion="polite">{error}</Text>}
   {!!notice&&<Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text>}
   {!props.ready&&!lastSaved&&<View style={styles.panel}>{button('Reload planning data',()=>{clearReview();props.onReload();})}<Text style={styles.copy}>Recheck saved Agenda, study and private plans without sending a schedule.</Text></View>}
   {!!lastSaved&&<View style={styles.panel} testID="agenda-batch-saved">
     <Text accessibilityRole="header" style={styles.heading}>Saved task times</Text>
     <Text style={styles.copy}>{formatProjectDate(lastSaved.plan.day)} · {lastSaved.zone}. Confirmed by the server for this account.</Text>
     {lastSaved.plan.rows.map(r=><Text key={r.id} style={styles.copy}>{r.title} · {r.time} · {r.minutes} min</Text>)}
     {button('View Agenda',()=>props.onBack(lastSaved.plan.day,true),false,true)}
     {button('Review more tasks',()=>{const index=Array.from({length:7},(_,i)=>studySlotDay(props.today,i)).indexOf(lastSaved.plan.day);setOffset(Math.max(0,index));setStart('');setEnd('');setLastSaved(null);clearReview();})}
   </View>}
   {!loaded&&<View style={styles.panel}>{button('Check saved schedule request',()=>void load())}</View>}
   {loaded&&(pending||damaged)&&<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>{damaged?'Unreadable local retry record':'Saved exact schedule review'}</Text>
    {!!pending&&<><Text style={styles.copy}>{formatProjectDate(pending.plan.day)} · {pending.zone}</Text>{pending.plan.rows.map(r=><Text key={r.id} style={styles.copy}>{r.title} · {r.time} · {r.minutes} min</Text>)}</>}
    {button('Check saved schedule request',()=>void load())}
    {!!pending&&pendingChecked&&button('Retry exact schedule',()=>void submit(true),!props.ready||pending.today!==props.today||pending.zone!==props.zone,true)}
    {(damaged||pendingChecked)&&(!confirmDiscard?button('Close local retry copy',()=>setConfirmDiscard(true)):<><Text style={styles.copy}>This only closes the local retry pointer. If a save already reached Agenda, those times stay. Check Agenda before reviewing new times.</Text>{button('Keep retry copy',()=>setConfirmDiscard(false))}{button('Confirm closing local copy',()=>void discard())}</>)}
   </View>}
   {loaded&&!pending&&!damaged&&!lastSaved&&<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>Your available time</Text>
    <View style={styles.row}>{button('Previous day',()=>{setOffset(n=>n-1);clearReview();},offset===0)}{button('Next day',()=>{setOffset(n=>n+1);clearReview();},offset===6)}</View>
    <Text accessibilityLiveRegion="polite" style={styles.heading}>{offset===0?'Today':offset===1?'Tomorrow':formatProjectDate(day)} · {formatProjectDate(day)}</Text>
    <Text style={styles.copy}>Profile timezone: {props.zone} · 24-hour clock</Text>
    <View style={styles.row}>{field('Window start',start,setStart,'16:30',5)}{field('Window end',end,setEnd,'19:00',5)}</View>
    {field('Rest minutes at start',rest,setRest,'0',3)}
    {button('Review available task times',()=>void review(),!props.ready,true)}
    {!props.ready&&<Text style={styles.copy}>Wait until Agenda and private plans are available. No schedule is sent while they are unverified.</Text>}
   </View>}
   {!!preview&&!pending&&<View style={styles.panel} testID="agenda-batch-review">
    <Text accessibilityRole="header" style={styles.heading}>Review your suggested times</Text>
    <Text style={styles.copy}>{formatProjectDate(preview.plan.day)} · {preview.plan.start} – {preview.plan.end} · {preview.plan.rest} min rest. Ten-minute gaps around assigned tasks are preserved. Up to eight in one save; review more later.</Text>
    {preview.plan.rows.map(r=><Pressable accessibilityRole="checkbox" accessibilityLabel={'Select suggested time for '+r.title+' · '+timeRange(r.at,r.end_at)+' · '+r.minutes+' min'} accessibilityState={{checked:selected.includes(r.id),disabled:busy}} disabled={busy}
      onPress={()=>setSelected(v=>v.includes(r.id)?v.filter(id=>id!==r.id):[...v,r.id])} style={[styles.task,selected.includes(r.id)&&styles.selected]}>
       <Text style={styles.heading}>{selected.includes(r.id)?'✓':'○'} {r.title}</Text><Text style={styles.copy}>{timeRange(r.at,r.end_at)} · {r.minutes} min</Text></Pressable>)}
    {!preview.plan.rows.length&&<Text style={styles.copy}>No untimed one-off task fits this window. Leave it free or choose another window.</Text>}
    {preview.notScheduled>0&&<Text style={styles.copy}>{preview.notScheduled} other task{preview.notScheduled===1?'':'s'} left unchanged.</Text>}
    {!!preview.needsDetails.length&&<Text style={styles.copy}>Needs a time or duration: {preview.needsDetails.slice(0,5).join(', ')}{preview.needsDetails.length>5?' and more':''}. X will not guess.</Text>}
    {!!preview.fixed.length&&<><Text style={styles.heading}>Existing commitments stay fixed</Text>{preview.fixed.slice(0,10).map(b=><Text key={b.id} style={styles.copy}>{b.title} · {timeRange(b.startAt,b.endAt)}</Text>)}{preview.fixed.length>10&&<Text style={styles.copy}>And {preview.fixed.length-10} more fixed commitments.</Text>}</>}
    {!!preview.overlaps.length&&<Text style={styles.copy}>Some existing commitments already overlap. New times avoid both.</Text>}
    {button('Save '+selected.length+' selected task time'+(selected.length===1?'':'s'),()=>void submit(false),!selected.length||!props.ready,true)}
    {button('Cancel review',clearReview)}
   </View>}
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:12,paddingBottom:28},hero:{gap:8,padding:14,backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12},eyebrow:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1},title:{color:blue.cream,fontSize:21,lineHeight:27,fontWeight:'800'},light:{color:blue.cream,fontSize:14,lineHeight:20},panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:10},heading:{fontSize:16,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.secondary},row:{flexDirection:'row',flexWrap:'wrap',gap:8},field:{flex:1,minWidth:86,gap:4},input:{borderRadius:7,borderColor:'#9995b2',borderWidth:1,minHeight:44,paddingHorizontal:8,backgroundColor:'#f7f3ff',color:'#32294A'},button:{minHeight:44,paddingHorizontal:10,paddingVertical:7,justifyContent:'center',alignItems:'center',flexShrink:1},disabled:{opacity:.55},task:{padding:10,gap:4,borderRadius:8,borderColor:blue.paperBorder,borderWidth:1,minHeight:48},selected:{borderColor:'#6B5C95',backgroundColor:'#f1eafc'},alert:{backgroundColor:'#f4dadd',color:'#782d37',padding:10,borderRadius:8,fontSize:14,lineHeight:20},notice:{backgroundColor:'#E5E9D4',color:'#34462b',padding:10,borderRadius:8,fontSize:14,lineHeight:20}});
