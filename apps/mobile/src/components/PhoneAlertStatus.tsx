import {openAlarmTimingSettings} from '../../modules/reminder-access';
import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Linking,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {readPhoneAlertAvailability,requestNotificationPermissions,type PhoneAlertAvailability,type PhoneAlertChannel} from '../lib/notifications';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {visualSemantics as tone} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={saved:boolean|null;draft:boolean|null;busy:boolean};
const channelCopy:Record<PhoneAlertChannel,string>={available:'Allowed by channel',blocked:'Blocked in phone settings',unknown:'Could not verify'};

export default function PhoneAlertStatus({saved,draft,busy}:Props){
 const styles=usePaletteStyles(base);
 const [status,setStatus]=useState<PhoneAlertAvailability|null>(Platform.OS==='web'?{kind:'browser'}:null);
 const [action,setAction]=useState<'read'|'request'|'settings'|'timing'|null>(null);
 const [error,setError]=useState('');
 const sequence=useRef(0),mounted=useRef(false),working=useRef(false),queued=useRef(false);
 const refresh=useCallback(async(request=false)=>{
  if(working.current){if(!request)queued.current=true;return;}
  working.current=true;const id=++sequence.current;
  setAction(request?'request':'read');setError('');
  try{
   if(request)await requestNotificationPermissions();
   // Returning from the OS while a read is in flight requires one fresh
   // read, not a stale granted/denied snapshot overwritten later.
   let result:PhoneAlertAvailability;
   do{queued.current=false;result=await readPhoneAlertAvailability();}while(mounted.current&&sequence.current===id&&queued.current);
   if(mounted.current&&sequence.current===id)setStatus(result);
  }catch{
   if(mounted.current&&sequence.current===id){setStatus({kind:'unknown'});setError('Could not check phone alerts. Try again.');}
  }finally{
   if(sequence.current===id){working.current=false;if(mounted.current)setAction(null);}
  }
 },[]);
 useEffect(()=>{
  mounted.current=true;working.current=false;queued.current=false;
  if(Platform.OS==='web')return()=>{mounted.current=false;};
  void refresh();
  const subscription=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
  return()=>{mounted.current=false;sequence.current++;subscription.remove();};
 },[refresh]);

 const openSettings=async(timing=false)=>{
  if(working.current)return;
  working.current=true;const id=++sequence.current;setAction(timing?'timing':'settings');setError('');let opened=false;
  try{if(timing){if(!await openAlarmTimingSettings())throw Error('Alarm settings unavailable');}else await Linking.openSettings();opened=true;}
  catch{if(mounted.current&&sequence.current===id)setError(timing?'Open Android Settings → Alarms & reminders → LifeQuest.':'Open your phone settings, then find LifeQuest notifications.');}
  finally{if(sequence.current===id){working.current=false;if(mounted.current){setAction(null);if(opened)void refresh();}}}
 };
 const current=status?.kind,channels=status?.kind==='allowed'?[status.task,status.medication]:[];
 const channelIssue=channels.some(value=>value==='blocked'||value==='unknown');
 const timing=status?.kind==='allowed'?status.timing:null;
 const blocked=current==='permission-blocked'||current==='permission-needed'||current==='limited-ios'||channelIssue||timing==='approximate'||current==='unknown';
 const appearance=current==='browser'?tone.plan:blocked?tone.pending:current==='allowed'?tone.care:tone.muted;
 const heading=current==='browser'?'Phone alerts · browser':current==='permission-needed'?'Phone permission needed':current==='permission-blocked'?'Phone alerts blocked':current==='allowed'?(channelIssue?'Check phone channels':'Phone permission allowed'):current==='limited-ios'?'Limited phone alerts':current==='unknown'?'Phone status unavailable':'Checking phone alerts…';
 const copy=current==='browser'?'This browser cannot deliver phone alerts. Check them in the installed app.':current==='permission-needed'?'LifeQuest does not have phone notification permission yet.':current==='permission-blocked'?'Notifications are disabled in your phone settings.':current==='limited-ios'?'The phone allows limited delivery. Banners or sounds may still be disabled.':current==='allowed'?(channelIssue?'Review LifeQuest notifications in phone settings, then check again. Allowed channels do not guarantee delivery.':'Saved times and quiet hours affect delivery. Open phone settings to change or turn off permission.'):current==='unknown'?'The phone could not report its current permission. No delivery is assumed.':'Reading current device permission without requesting it.';
 const disabled=busy||action!==null;
 const control=(label:string,onPress:()=>void,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{disabled}} onPress={onPress}
    style={({pressed})=>[primary?styles.primary:styles.secondary,disabled&&styles.disabled,pressed&&styles.pressed]}><Text style={primary?styles.primaryLabel:styles.secondaryLabel}>{label}</Text></Pressable>;
 return <View testID="phone-alert-status" style={[styles.panel,{backgroundColor:appearance.surface,borderColor:appearance.border}]}>
  <Text accessibilityRole="header" accessibilityLiveRegion="polite" testID="phone-alert-heading" style={[styles.title,{color:appearance.ink}]}>{heading}</Text>
  <Text style={[styles.copy,{color:appearance.ink}]}>{copy}</Text>
  <View style={[styles.saved,{borderColor:appearance.border}]}>
   <Text testID="phone-alert-saved" style={[styles.label,{color:appearance.ink}]}>{saved===null?'Account reminder setting not verified':'Saved X reminders: '+(saved?'On':'Off')}</Text>
   {saved!==draft&&<Text testID="phone-alert-draft" style={[styles.copy,{color:appearance.ink}]}>Draft: {draft?'On':'Off'} · Save changes to apply.</Text>}
   <Text style={[styles.copy,{color:appearance.ink}]}>Medication alerts are separate.</Text>
  </View>
  {status?.kind==='allowed'&&status.task!==null&&<View style={styles.channels}>
   <Text testID="phone-alert-task-channel" style={[styles.copy,{color:appearance.ink}]}>Task, study & care windows: {channelCopy[status.task]}</Text>
   <Text testID="phone-alert-medication-channel" style={[styles.copy,{color:appearance.ink}]}>Medication: {status.medication===null?'Could not verify':channelCopy[status.medication]}</Text>
   {timing!==null&&<><Text testID="phone-alert-timing" style={[styles.label,{color:appearance.ink}]}>Alarm timing: {timing==='exact'?'Exact alarms allowed':timing==='approximate'?'May be delayed':'Could not verify'}</Text>{timing==='approximate'&&<Text style={[styles.copy,{color:appearance.ink}]}>Android exact-alarm access is off. Alerts can arrive later than their saved time. You can review this separately in phone settings.</Text>}</>}
  </View>}
  {current!=='browser'&&<View style={styles.controls}>
   {current==='permission-needed'&&saved&&draft&&control('Allow phone alerts',()=>void refresh(true),true)}
   {current!=='permission-needed'&&(current==='permission-blocked'||current==='limited-ios'||current==='allowed')&&control('Open phone settings',()=>void openSettings(),current!=='allowed'||channelIssue)}
   {timing==='approximate'&&control('Open alarm timing settings',()=>void openSettings(true),!channelIssue)}
   {control(action==='read'?'Checking phone alerts…':'Check phone alerts',()=>void refresh())}
  </View>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={[styles.copy,{color:appearance.ink}]}>{error}</Text>}
 </View>;
}
const base=StyleSheet.create({
 panel:{borderWidth:1,borderRadius:10,padding:10,gap:6},
 title:{fontSize:14,lineHeight:19,fontWeight:'800'},label:{fontSize:12,lineHeight:17,fontWeight:'800'},copy:{fontSize:12,lineHeight:17},
 saved:{borderTopWidth:1,paddingTop:6,gap:3},channels:{gap:3},controls:{gap:6},
 primary:{...buttonArt.tile,alignItems:'center',justifyContent:'center',padding:8,minHeight:44},primaryLabel:{...buttonArt.label,textAlign:'center',fontSize:13},
 secondary:{borderRadius:8,borderWidth:1,borderColor:tone.plan.border,backgroundColor:tone.plan.surface,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},
 secondaryLabel:{color:tone.plan.ink,fontSize:13,lineHeight:18,fontWeight:'700',textAlign:'center'},
 pressed:{opacity:.8},disabled:{opacity:.55},
});
