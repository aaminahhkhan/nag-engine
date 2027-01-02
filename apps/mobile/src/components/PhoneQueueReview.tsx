import {useEffect,useRef,useState} from 'react';
import {AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,pausedQueuedPhoneAlerts,profileDayKey,validLifeQuestTimezone,type AndroidPhoneQueueSnapshot,type DeviceAlertPreferences,type QueuedPhoneAlert} from '@foundation/core';
import {readAndroidPhoneQueue} from '../lib/notifications';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Reader=(owner:string,isCurrent:()=>boolean)=>Promise<AndroidPhoneQueueSnapshot|null>;
type Props={owner:string;zone:string;savedGlobal:boolean;selected:DeviceAlertPreferences|null;quietStart?:string|null;quietEnd?:string|null;busy:boolean;platform?:typeof Platform.OS;read?:Reader};
const labels:Record<QueuedPhoneAlert['kind'],string>={'task-start':'Task start','task-check-in':'Task check-in',study:'Study session',care:'Meal/water window',prayer:'Prayer start'};
const PAGE=12,MAX_AGE=2*60000;
const dateLabel=(ms:number,zone:string)=>{const day=profileDayKey(new Date(ms),zone);return day?formatProjectDate(day):'Date unavailable';};
const time=(ms:number,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));

/** Explicit one-shot, owner-scoped view of Android's pending request registry.
 * The snapshot is neither a scheduler nor a delivery receipt. */
export default function PhoneQueueReview({owner,zone,savedGlobal,selected,quietStart,quietEnd,busy,platform=Platform.OS,read=readAndroidPhoneQueue}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const key=JSON.stringify([owner,zone,savedGlobal,selected,quietStart??null,quietEnd??null,busy]);
 const [open,setOpen]=useState(false),[snapshot,setSnapshot]=useState<{key:string;value:AndroidPhoneQueueSnapshot}|null>(null),[checking,setChecking]=useState(false),[notice,setNotice]=useState(''),[limit,setLimit]=useState(PAGE);
 const serial=useRef(0),running=useRef(false),live=useRef({key,busy,open});live.current={key,busy,open};
 const invalidate=(text:string)=>{++serial.current;running.current=false;setChecking(false);setSnapshot(null);setLimit(PAGE);setNotice(text);};
 useEffect(()=>{
  invalidate(open?'Saved alert settings changed. Check the pending queue again.':'');
  return()=>{++serial.current;running.current=false;};
 },[key]);
 useEffect(()=>{
  if(platform!=='android'||!open)return;
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')invalidate('The app left the foreground. Check the pending queue again.');});
  return()=>sub.remove();
 },[open,platform]);
 useEffect(()=>{
  if(!snapshot)return;
  const expire=()=>{const age=Date.now()-snapshot.value.checkedAtMs;if(age<0||age>=MAX_AGE)invalidate('This check expired. Check the pending queue again.');};
  const timeout=setTimeout(expire,Math.max(1,snapshot.value.checkedAtMs+MAX_AGE-Date.now()));
  const interval=setInterval(expire,15000);return()=>{clearTimeout(timeout);clearInterval(interval);};
 },[snapshot]);
 const check=async(first=false)=>{
  if(platform!=='android'||busy||running.current)return;
  if(!validLifeQuestTimezone(zone)){setNotice('Your saved profile timezone could not be verified. Review Settings before checking.');return;}
  const id=++serial.current,scope=key;running.current=true;setChecking(true);setSnapshot(null);setNotice('');setLimit(PAGE);
  const current=()=>serial.current===id&&live.current.key===scope&&!live.current.busy&&(first||live.current.open);
  try{
   const result=await read(owner,current);
   if(current()){
    if(result)setSnapshot({key:scope,value:result});
    else setNotice('Could not verify the pending Android queue. Check again.');
   }
  }catch{if(current())setNotice('Could not verify the pending Android queue. Check again.');}
  finally{if(serial.current===id){running.current=false;setChecking(false);}}
 };
 const action=(label:string,onPress:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
  style={[primary?buttons.primary:buttons.tile,s.action,disabled&&s.disabled]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const value=snapshot?.key===key&&Date.now()>=snapshot.value.checkedAtMs&&Date.now()-snapshot.value.checkedAtMs<MAX_AGE?snapshot.value:null;
 const paused=value?pausedQueuedPhoneAlerts(value,savedGlobal,selected):0;
 return <View testID="phone-queue-review" style={s.panel}>
  {!open?<>{action('Review pending Android alerts',()=>{setOpen(true);setNotice('');void check(true);},false,busy)}
   <Text style={s.copy}>Check which requests Android actually reports, separately from your saved reminder plan.</Text></>:
   <View testID="phone-queue-result" style={s.card}>
    <Text style={s.eyebrow}>ON THIS PHONE</Text><Text accessibilityRole="header" style={s.title}>Pending phone alerts</Text>
    {platform!=='android'?<View style={s.notice}><Text accessibilityRole="header" style={s.noticeTitle}>{platform==='web'?'Android queue unavailable in this browser':'Android queue available only on Android'}</Text><Text style={s.noticeText}>This view cannot verify the phone’s pending requests. Use the installed Android app. Saved reminder plans and permission settings are separate.</Text></View>:<>
     <Text style={s.copy}>Read-only Android request snapshot for your account. No alert was sent, changed or cancelled.</Text>
     {checking&&<Text accessibilityLiveRegion="polite" style={s.copy}>Checking pending phone requests…</Text>}
     {!!notice&&<Text accessibilityRole="alert" style={s.warning}>{notice}</Text>}
     {value&&<>
      <View style={value.unverified||paused?s.notice:s.summary} testID="phone-queue-summary">
       <Text accessibilityRole="header" style={value.unverified||paused?s.noticeTitle:s.summaryTitle}>{value.items.length?value.items.length+' verified queued '+(value.items.length===1?'alert':'alerts'):'No verified pending task, study, prayer or meal/water alerts'}</Text>
       <Text style={s.copy}>Checked {time(value.checkedAtMs,zone)} · {dateLabel(value.checkedAtMs,zone)} ({zone})</Text>
       <Text style={s.copy}>Task {value.items.filter(r=>r.category==='task').length} · Study {value.items.filter(r=>r.category==='study').length} · Meal/water {value.items.filter(r=>r.category==='care').length} · Prayer {value.items.filter(r=>r.category==='prayer').length}</Text>
      </View>
      {!!paused&&<Text accessibilityRole="alert" style={s.warning}>{paused} queued {paused===1?'request remains':'requests remain'} for a paused saved setting. Check again after the app updates. A queue entry does not mean delivery.</Text>}
      {selected===null&&<Text style={s.warning}>Device category selections are not verified. The numbers above are only the Android queue snapshot.</Text>}
      {value.unverified&&<Text style={s.warning}>Some app requests could not be matched to a verified upcoming alert. The list is not a complete delivery report.</Text>}
      {value.items.slice(0,limit).map((row,index)=>{
       const state=!savedGlobal||selected?.[row.category]===false?'Saved setting paused':selected===null?'Selection unverified':null;
       return <View key={row.kind+':'+row.atMs+':'+index} style={[s.row,state&&s.rowWarning]} testID="phone-queue-row"><View style={s.rowText}><Text style={s.rowTitle}>{labels[row.kind]}</Text><Text style={s.copy}>{dateLabel(row.atMs,zone)} · {time(row.atMs,zone)}</Text>{!!state&&<Text style={s.rowState}>{state}</Text>}</View><Text style={s.tag}>Queued</Text></View>;
      })}
      {value.items.length>limit&&action('Show next '+Math.min(PAGE,value.items.length-limit)+' queued alerts',()=>setLimit(n=>n+PAGE),false,checking||busy)}
     </>}
     <Text style={s.copy}>Only task, study, prayer, and meal/water requests with verified account identity and Android time are included. Medication alerts are handled separately. Request times, quiet hours, permission, alarm access and battery settings can affect delivery.</Text>
     {action('Check pending Android alerts',()=>void check(),true,busy||checking)}
    </>}
    {action('Close pending alert review',()=>{invalidate('');setOpen(false);})}
   </View>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:6},card:{padding:12,gap:9,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:.8,color:blue.secondary},title:{fontSize:20,lineHeight:25,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:18,color:blue.ink},summary:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border,borderWidth:1,borderRadius:9,padding:10,gap:6},
 summaryTitle:{color:meaning.care.ink,fontWeight:'800',fontSize:17,lineHeight:22},notice:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1,borderRadius:9,padding:10,gap:6},
 noticeTitle:{color:meaning.pending.ink,fontWeight:'800',fontSize:16,lineHeight:21},noticeText:{color:meaning.pending.ink,fontSize:13,lineHeight:19},
 warning:{color:meaning.pending.ink,backgroundColor:meaning.pending.surface,borderRadius:8,padding:9,fontSize:13,lineHeight:19,fontWeight:'700'},
 row:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,borderRadius:8,minHeight:54,padding:10},rowWarning:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},
 rowText:{flex:1,minWidth:0,gap:3},rowTitle:{fontSize:14,lineHeight:19,fontWeight:'800',color:blue.ink},rowState:{fontSize:12,lineHeight:17,fontWeight:'700',color:meaning.pending.ink},tag:{fontSize:12,fontWeight:'800',color:meaning.plan.ink},
 action:{minHeight:44,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.5},
});
