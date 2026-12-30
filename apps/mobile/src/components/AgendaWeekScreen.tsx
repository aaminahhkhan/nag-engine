import {useEffect,useMemo,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {profileDayKey,weeklyOverview,weeklyOverviewContainsDate,type HomeTaskItem,type ProjectCard,type ProtectedTime,type NamedStudyBlock} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import WeeklyOverviewPanel from './WeeklyOverviewPanel';

type Props={
 owner:string;today:string;zone:string;ready:boolean;tasks:readonly HomeTaskItem[];cards:readonly ProjectCard[];
 protectedTimes:readonly ProtectedTime[];privateReminders:readonly NamedStudyBlock[];
 initialExpanded?:string;verify:()=>Promise<boolean>;onReload:()=>Promise<void>;
 onDate:(date?:string)=>void;onClose:()=>void;
};

/** The ordinary Agenda uses the same saved projection as X's workload map.
 * No new planner or write path. Verify private bytes and the current loaded
 * account/calendar before displaying or following a dated selection. */
export default function AgendaWeekScreen({owner,today,zone,ready,tasks,cards,protectedTimes,privateReminders,initialExpanded,verify,onReload,onDate,onClose}:Props){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons);
 const rows=useMemo(()=>weeklyOverview(tasks,cards,protectedTimes,today,zone,privateReminders),[tasks,cards,protectedTimes,today,zone,privateReminders]);
 const source=useMemo(()=>JSON.stringify([owner,today,zone,rows]),[owner,today,zone,rows]);
 const current=useRef({source,owner,today,zone,ready,verify,onDate,onClose});
 current.current={source,owner,today,zone,ready,verify,onDate,onClose};
 const [verified,setVerified]=useState<string|null>(null),[checking,setChecking]=useState(true),[failed,setFailed]=useState(false),[peerChanged,setPeerChanged]=useState(false),[refreshing,setRefreshing]=useState(false),[attempt,setAttempt]=useState(0);
 const serial=useRef(0),mounted=useRef(false),navigation=useRef(false),refreshLock=useRef(false);
 const matches=(expected:string)=>{const live=current.current;return mounted.current&&live.ready&&live.source===expected&&profileDayKey(new Date(),live.zone)===live.today;};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++serial.current;};},[]);
 useEffect(()=>{
  const close=()=>{++serial.current;current.current.onClose();return true;};
  if(Platform.OS==='web'){
   const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close();}};
   window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  }
  const subscription=BackHandler.addEventListener('hardwareBackPress',close);return()=>subscription.remove();
 },[]);
 // The card adapter deliberately does not silently reload another tab's
 // private edits. Hide this readback immediately and require an explicit
 // refresh. Listen only to the current account's exact document keys.
 useEffect(()=>{
  if(Platform.OS!=='web')return;
  const keys=new Set(['@lifequest/project-cards/v1/'+owner,'@lifequest/protected-time/v1/'+owner,'@lifequest/medications/v1/'+owner]);
  const changed=(event:StorageEvent)=>{
   if(event.storageArea!==window.localStorage||event.oldValue===event.newValue&&event.key!==null||event.key!==null&&!keys.has(event.key))return;
   ++serial.current;navigation.current=false;setVerified(null);setChecking(false);setPeerChanged(true);
  };
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[owner]);
 useEffect(()=>{
  const token=++serial.current;navigation.current=false;setVerified(null);setFailed(false);
  if(peerChanged||!ready){setChecking(false);return;}
  setChecking(true);
  void current.current.verify().catch(()=>false).then(ok=>{
   if(!mounted.current||token!==serial.current)return;
   setChecking(false);if(ok&&matches(source))setVerified(source);else setFailed(true);
  });
  return()=>{++serial.current;};
 },[source,ready,attempt,peerChanged]);
 const available=verified===source&&ready&&!failed&&!peerChanged&&!refreshing&&profileDayKey(new Date(),zone)===today;
 async function open(date?:string){
  if(navigation.current||!available||!matches(source)||date&&!weeklyOverviewContainsDate(today,date))return;
  navigation.current=true;setChecking(true);const token=++serial.current;
  const ok=await current.current.verify().catch(()=>false);
  if(!mounted.current||token!==serial.current)return;
  navigation.current=false;setChecking(false);
  if(!ok||!matches(source)){setVerified(null);setFailed(true);return;}
  current.current.onDate(date);
 }
 async function refresh(){
  if(checking||refreshLock.current)return;
  refreshLock.current=true;++serial.current;setRefreshing(true);setVerified(null);setFailed(false);setPeerChanged(false);
  try{await onReload();}catch{/* Readiness and exact verification decide whether any rows can be shown. */}
  finally{refreshLock.current=false;if(mounted.current){setRefreshing(false);setAttempt(n=>n+1);}}
 }
 const pending=refreshing||checking;
 return <View style={s.root} testID="agenda-week-screen">
  <BlueHourHeader title="Your week" focusBack back={{label:'Back to Timeline',visibleLabel:'‹ Timeline',onPress:()=>{++serial.current;onClose();}}} action={{label:'Refresh week',visibleLabel:'Refresh',onPress:()=>void refresh(),disabled:pending}}/>
  <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
   {!available?<View style={s.status}>
    <Text accessibilityRole="header" style={s.title}>{pending?'Checking your saved week…':'Saved week unavailable'}</Text>
    <Text accessibilityLiveRegion="polite" style={s.copy}>{pending?'Reading your current Agenda and private plans.':failed||peerChanged?'Your saved plans changed or could not be verified. No dates or totals are shown.':'The complete saved calendar and private plans must be ready before reviewing the week.'}</Text>
    {!pending&&<Pressable accessibilityRole="button" onPress={()=>void refresh()} style={({pressed})=>[s.retry,pressed&&art.pressed]}><Text style={art.label}>Check saved week again</Text></Pressable>}
   </View>:<>
    <WeeklyOverviewPanel key={JSON.stringify([owner,today,zone])} days={rows} zone={zone} stale={false} workloadMap compactWorkload
      initialExpanded={initialExpanded&&weeklyOverviewContainsDate(today,initialExpanded)?initialExpanded:undefined}
      onClose={onClose} onTimeline={date=>void open(date)}/>
    {checking&&<Text accessibilityLiveRegion="polite" style={s.copy}>Checking the selected date…</Text>}
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},scroll:{flex:1},content:{padding:12,gap:10,paddingBottom:28},
 status:{backgroundColor:blue.paper,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,padding:16,gap:12},
 title:{fontSize:19,lineHeight:25,color:blue.ink,fontWeight:'800'},copy:{fontSize:14,lineHeight:20,color:semantic.muted.ink},
 retry:{...buttons.primary,minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:8}
});
