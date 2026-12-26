import {useEffect,useRef,useState} from 'react';
import {AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {laterPrivateReminderDay,profileDayKey,type MedicationStore} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {theme} from '../theme/theme';

export type LaterPrivateReminderSource={owner:string;store:MedicationStore;ready:boolean;verify:(store:MedicationStore)=>Promise<boolean>;retry:()=>void};
type Props={source?:LaterPrivateReminderSource;owner:string;day:string;today:string;zone:string;ready:boolean;revision:number};

/** Explicit, read-only disclosure. Never show identifiable health contents in
 * the plan; date navigation, account changes and document background close it. */
export default function LaterPrivateReminders({source,owner,day,today,zone,ready,revision}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [open,setOpen]=useState(false),[attempt,setAttempt]=useState(0),[limit,setLimit]=useState(6);
 const [result,setResult]=useState<{key:string;store:MedicationStore;clocks:string[];needsReview:boolean}|null>(null);
 const [failed,setFailed]=useState(false);
 const key=JSON.stringify([owner,day,today,zone,revision,attempt]);
 const available=!!source&&source.owner===owner&&source.ready&&ready;
 const generation=useRef(0);
 const current=useRef({key,source,available,open});current.current={key,source,available,open};
 const close=()=>{++generation.current;setOpen(false);setResult(null);setFailed(false);setLimit(6);};
 // No private timing remains visible after account/profile calendar changes,
 // route unmount or backgrounding. Active disclosure is not stored.
 useEffect(()=>{close();},[owner,day,today,zone]);
 useEffect(()=>{
  const listener=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const visibility=()=>{if(typeof document!=='undefined'&&document.hidden)close();};
  if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',visibility);
  return()=>{listener.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',visibility);};
 },[]);
 useEffect(()=>{
  const g=++generation.current;setResult(null);setFailed(false);setLimit(6);
  if(!open||!available||!source)return;
  const store=source.store;
  const valid=()=>generation.current===g&&current.current.open&&current.current.key===key&&current.current.source?.store===store&&current.current.available&&profileDayKey(new Date(),zone)===today;
  void source.verify(store).then(ok=>{
   if(!valid())return;
   if(!ok){setFailed(true);return;}
   const projection=laterPrivateReminderDay(store,today,day,zone);
   if(!projection){setFailed(true);return;}
   setResult({key,store,...projection});
  }).catch(()=>{if(valid())setFailed(true);});
  return()=>{++generation.current;};
 },[open,available,source?.store,source?.verify,key,today,day,zone]);
 const verified=open&&available&&result?.key===key&&result.store===source?.store;
 const hide=()=>close();
 const reveal=()=>{setOpen(true);setAttempt(n=>n+1);};
 return <View style={s.section} testID="later-private-reminders">
  <View style={s.head}><Text accessibilityRole="header" style={s.title}>Private reminders</Text><Text style={s.tag}>ON THIS DEVICE</Text></View>
  <Text style={s.copy}>{open?'Saved reminder times in your calendar zone. Schedule only, not intake, dose, duration or an alert guarantee.':'Timing is hidden until you choose to show it.'}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={open?'Hide private reminder times':'Show private reminder times'} accessibilityState={{expanded:open}} onPress={open?hide:reveal} style={[s.toggle,buttons.tile]}><Text style={buttons.label}>{open?'Hide times':'Show reminder times'}</Text></Pressable>
  {open&&!verified&&<><Text accessibilityLiveRegion="polite" style={s.copy}>{!available||failed?'Private reminder times could not be verified. No empty schedule assumed.':'Checking private reminder times…'}</Text>
   {(!available||failed)&&source?.owner===owner&&<Pressable accessibilityRole="button" onPress={()=>{source.retry();setAttempt(n=>n+1);}} style={[s.toggle,buttons.tile]}><Text style={buttons.label}>Reload private reminders</Text></Pressable>}</>}
  {verified&&result&&<>
   {result.needsReview&&<View style={s.warning}><Text style={s.warningCopy}>A reminder near this date needs clock review. No ambiguous time is shown.</Text></View>}
   {!result.clocks.length?<Text style={s.copy}>{result.needsReview?'No verified times to show.':'No saved reminder times on this date.'}</Text>:<>
    <Text style={s.copy}>{result.clocks.length} distinct scheduled {result.clocks.length===1?'time':'times'} · simultaneous reminders share one time.</Text>
    <View style={s.times}>{result.clocks.slice(0,limit).map(clock=><View key={clock} style={s.time}><Text style={s.clock}>{clock}</Text><Text style={s.caption}>Private reminder</Text></View>)}</View>
    {result.clocks.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(n=>n+8)} style={[s.toggle,buttons.tile]}><Text style={buttons.label}>Show more reminder times</Text></Pressable>}
   </>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 section:{gap:8,borderTopWidth:1,borderColor:theme.colors.border,paddingTop:12,marginTop:4},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:5},
 title:{fontSize:15,fontWeight:'800',color:theme.colors.textPrimary},tag:{fontSize:10,fontWeight:'800',letterSpacing:.45,color:semantic.muted.ink,backgroundColor:semantic.muted.surface,paddingHorizontal:6,paddingVertical:4,borderRadius:5},
 copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},
 toggle:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},
 times:{gap:7},time:{minHeight:44,flexDirection:'row',alignItems:'center',gap:12,padding:10,backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8},
 clock:{fontSize:19,fontWeight:'800',color:semantic.muted.ink},caption:{fontSize:13,fontWeight:'700',color:semantic.muted.ink,flexShrink:1},
 warning:{padding:10,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8},warningCopy:{fontSize:13,lineHeight:19,color:semantic.pending.ink}
});
