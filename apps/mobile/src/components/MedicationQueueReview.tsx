import {useEffect,useRef,useState} from 'react';
import {AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,profileDayKey,validLifeQuestTimezone,type MedicationPhoneQueueSnapshot,type MedicationStore} from '@foundation/core';
import {readMedicationPhoneQueue} from '../lib/notifications';
import type {useMedicationLog} from '../lib/useMedicationLog';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const PAGE=8,MAX_AGE=120000;
type Reader=(owner:string,store:MedicationStore,zone:string,isCurrent:()=>boolean)=>Promise<MedicationPhoneQueueSnapshot|null>;
export default function MedicationQueueReview({log,zone,profileReady,platform=Platform.OS,read=readMedicationPhoneQueue,compact=false,statusCopy}:{log:Pick<ReturnType<typeof useMedicationLog>,'owner'|'store'|'ready'|'saving'|'error'|'notificationStatus'|'verifyCurrent'>;zone:string;profileReady:boolean;platform?:typeof Platform.OS;read?:Reader;compact?:boolean;statusCopy?:string}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const ready=profileReady&&log.ready&&!log.saving&&!log.error&&validLifeQuestTimezone(zone)&&(platform!=='android'||log.notificationStatus!=='idle');
 const [open,setOpen]=useState(false),[snapshot,setSnapshot]=useState<{owner:string;store:MedicationStore;zone:string;status:string;value:MedicationPhoneQueueSnapshot}|null>(null),[notice,setNotice]=useState(''),[checking,setChecking]=useState(false),[limit,setLimit]=useState(PAGE);
 const serial=useRef(0),lock=useRef(false),live=useRef({owner:log.owner,store:log.store,zone,ready,status:log.notificationStatus,open});
 live.current={owner:log.owner,store:log.store,zone,ready,status:log.notificationStatus,open};
 const invalidate=(message:string)=>{++serial.current;lock.current=false;setChecking(false);setSnapshot(null);setLimit(PAGE);setNotice(message);};
 useEffect(()=>{invalidate(open?'Saved private reminders or device status changed. Check again.':'');return()=>{++serial.current;lock.current=false;};},[log.owner,log.store,zone,ready,log.notificationStatus]);
 useEffect(()=>{if(!open||platform!=='android')return;const sub=AppState.addEventListener('change',state=>{if(state!=='active')invalidate('The app left the foreground. Check again.');});return()=>sub.remove();},[open,platform]);
 useEffect(()=>{if(!snapshot)return;const expire=()=>{const age=Date.now()-snapshot.value.checkedAtMs;if(age<0||age>=MAX_AGE)invalidate('This private queue check expired. Check again.');};const timer=setTimeout(expire,Math.max(1,snapshot.value.checkedAtMs+MAX_AGE-Date.now()));const tick=setInterval(expire,15000);return()=>{clearTimeout(timer);clearInterval(tick);};},[snapshot]);
 async function check(first=false){
  if(platform!=='android'||!ready||lock.current)return;
  const id=++serial.current,source=log.store,owner=log.owner,status=log.notificationStatus;
  const current=()=>serial.current===id&&live.current.owner===owner&&live.current.store===source&&live.current.zone===zone&&live.current.ready&&live.current.status===status&&(first||live.current.open);
  lock.current=true;setChecking(true);setSnapshot(null);setNotice('');setLimit(PAGE);
  try{
   if(!await log.verifyCurrent(source)||!current()){if(current())setNotice('The saved records could not be verified. Check again.');return;}
   const result=await read(owner,source,zone,current);
   if(!current())return;
   if(!result||!await log.verifyCurrent(source)||!current()){if(current())setNotice('Could not verify the pending private alerts. Check again.');return;}
   setSnapshot({owner,store:source,zone,status,value:result});
  }catch{if(current())setNotice('Could not verify the pending private alerts. Check again.');}
  finally{if(serial.current===id){lock.current=false;setChecking(false);}}
 }
 const action=(label:string,onPress:()=>void,primary=false,disabled=false,secondary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{disabled}} onPress={onPress}
  style={({pressed})=>[primary?buttons.primary:buttons.tile,s.action,secondary&&s.secondaryAction,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={secondary?s.secondaryLabel:buttons.label}>{label}</Text></Pressable>;
 const value=snapshot&&ready&&snapshot.owner===log.owner&&snapshot.store===log.store&&snapshot.zone===zone&&snapshot.status===log.notificationStatus&&Date.now()>=snapshot.value.checkedAtMs&&Date.now()-snapshot.value.checkedAtMs<MAX_AGE?snapshot.value:null;
 const regular=value?.items.filter(i=>i.kind==='scheduled').length??0,snoozes=value?.items.filter(i=>i.kind==='snoozed').length??0;
 const date=(ms:number)=>formatProjectDate(profileDayKey(new Date(ms),zone)??'')+' · '+new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));
 return <View style={s.panel} testID="private-medication-queue">
  {!open?<View style={compact?s.compactEntry:s.entry}>{action('Check pending private alerts',()=>{setOpen(true);setNotice('');void check(true);},false,!ready,compact)}
  {compact&&!!statusCopy&&<Text accessibilityLiveRegion="polite" style={s.compactStatus}>{statusCopy}</Text>}
  {!compact&&<Text style={s.copy}>See what this phone actually reports, separate from your saved schedule.</Text>}</View>:
  <View style={s.card} testID="private-medication-queue-result">
   <Text style={s.kicker}>ON THIS PHONE · PRIVATE</Text><Text accessibilityRole="header" style={s.title}>Pending private alerts</Text>
   {!!statusCopy&&<Text accessibilityLiveRegion="polite" style={s.copy}>{statusCopy}</Text>}
   {platform!=='android'?<View style={s.warning}><Text style={s.warningTitle}>{platform==='web'?'Android queue unavailable in this browser':'Android queue only available on Android'}</Text><Text style={s.copy}>Saved schedules are still available. This view cannot verify actual pending phone requests.</Text></View>:<>
    <Text style={s.copy}>Read-only. No alert is sent, changed or cancelled by this check.</Text>
    {checking&&<Text accessibilityLiveRegion="polite" style={s.copy}>Checking pending private alerts…</Text>}
    {!!notice&&<Text accessibilityRole="alert" style={s.warningTitle}>{notice}</Text>}
    {value&&<>
     <View style={s.summary}><Text accessibilityRole="header" style={s.summaryTitle}>{value.items.length} verified pending {value.items.length===1?'alert':'alerts'}</Text><Text style={s.copy}>Scheduled {regular} · Snoozed {snoozes}</Text><Text style={s.copy}>Checked {date(value.checkedAtMs)} ({zone})</Text></View>
     {value.expectedRegular!==regular&&<View style={s.warning}><Text style={s.warningTitle}>{Math.max(0,value.expectedRegular-regular)} saved upcoming {value.expectedRegular-regular===1?'slot is':'slots are'} not verified in the pending queue.</Text><Text style={s.copy}>Older unverified requests, permission and device scheduling can affect this result. Check again after the app refreshes.</Text></View>}
     {value.unverified&&<Text style={s.warningTitle}>Some current-account requests could not be verified. Older or other-account requests are not shown.</Text>}
     {value.items.slice(0,limit).map((row,index)=><View key={row.kind+':'+row.atMs+':'+index} style={s.row}><Text style={s.rowTitle}>{row.kind==='scheduled'?'Scheduled reminder':'Snoozed reminder'}</Text><Text style={s.copy}>{date(row.atMs)}</Text></View>)}
     {value.items.length>limit&&action('Show more private alerts',()=>setLimit(n=>n+PAGE))}
     <Text style={s.copy}>Times are shown in your profile timezone. A pending request is not proof of delivery or of an intake. No names, doses or instructions are shown here.</Text>
    </>}
    {action('Check again',()=>void check(),true,!ready||checking)}
   </>}
   {action('Close private alert check',()=>{invalidate('');setOpen(false);})}
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:5},compactEntry:{gap:4},compactStatus:{fontSize:12,lineHeight:17,color:blue.secondary},secondaryAction:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.border},secondaryLabel:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},entry:{gap:6,padding:9,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9},card:{gap:9,padding:12,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,backgroundColor:blue.paper},
 kicker:{color:blue.secondary,fontWeight:'800',fontSize:11,letterSpacing:.7},title:{color:blue.ink,fontWeight:'800',fontSize:18,lineHeight:23},copy:{color:blue.ink,fontSize:13,lineHeight:19},
 summary:{gap:4,padding:10,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8},summaryTitle:{color:semantic.care.ink,fontWeight:'800',fontSize:17},
 warning:{gap:4,padding:9,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8},warningTitle:{color:semantic.pending.ink,fontWeight:'800',fontSize:14,lineHeight:19},
 row:{gap:3,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,padding:8,borderRadius:8},rowTitle:{color:semantic.plan.ink,fontWeight:'800',fontSize:14},
 action:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5}
});
