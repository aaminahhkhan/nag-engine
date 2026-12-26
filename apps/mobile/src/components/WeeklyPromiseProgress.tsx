import {useEffect,useState} from 'react';
import {Text,StyleSheet,View,Pressable} from 'react-native';
import {formatProjectDate,parseWeeklyPromiseProgress,type WeeklyPromiseRule,type WeeklyPromiseProgress as Progress} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function WeeklyPromiseProgress({owner,id,day,zone,rule,refreshKey}:{owner:string;id:string;day:string;zone:string;rule:WeeklyPromiseRule;refreshKey:string}){
 const styles=usePaletteStyles(base);
 const [snapshot,setSnapshot]=useState<{key:string;state:Progress|null;error:boolean}|null>(null),[retry,setRetry]=useState(0);
 const key=JSON.stringify([owner,id,day,zone,rule,refreshKey,retry]);
 const state=snapshot?.key===key?snapshot.state:null,error=snapshot?.key===key&&snapshot.error;
 useEffect(()=>{
  let live=true;
  setSnapshot({key,state:null,error:false});
  void(async()=>{
   if(!supabase){if(live)setSnapshot({key,state:null,error:true});return;}
   try{
    const before=await supabase.auth.getSession();
    if(!live)return; if(before.error||before.data.session?.user.id!==owner){setSnapshot({key,state:null,error:true});return;}
    const {data,error}=await supabase.rpc('get_weekly_promise_progress',{expected_owner:owner,expected_zone:zone,expected_today:day,expected_promise:id});
    const after=await supabase.auth.getSession();
    if(!live)return;
    const parsed=!error&&!after.error&&after.data.session?.user.id===owner&&parseWeeklyPromiseProgress(data,owner,id,day,rule);
    setSnapshot({key,state:parsed||null,error:!parsed});
   }catch{if(live)setSnapshot({key,state:null,error:true});}
  })();
  return()=>{live=false};
 },[key,owner,id,day,zone]);
 return <View style={styles.panel} testID={'weekly-progress-'+id}>
  {state?.status==='active'?<>
   <Text style={styles.title}>{state.completed} / {state.target} completions this week</Text>
   <View accessibilityRole="progressbar" accessibilityLabel="Weekly routine promise progress" accessibilityValue={{min:0,max:state.target,now:Math.min(state.completed,state.target)}} style={styles.track}><View style={[styles.fill,{width:(Math.min(state.completed,state.target)/state.target*100)+'%'}]}/></View>
   <Text style={styles.copy}>Week through {formatProjectDate(state.end)}. {state.recorded} of {state.expected} planned days have saved records so far. Result is checked after Sunday.</Text>
  </>:state?.status==='paused'?<Text style={styles.copy}>Paused after a routine or time-zone change. End and review a new weekly promise when ready.</Text>:state?.status==='scheduled'?<Text style={styles.copy}>Your first week starts {formatProjectDate(state.start!)}.</Text>:<Text style={styles.copy}>{error?'Could not verify this week’s saved progress.':'Opening saved weekly progress…'}</Text>}
  {error&&<Pressable accessibilityRole="button" onPress={()=>setRetry(v=>v+1)} style={styles.retry}><Text style={styles.retryText}>Retry weekly progress</Text></Pressable>}
 </View>;
}
const base=StyleSheet.create({panel:{gap:6,padding:9,borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 title:{fontWeight:'700',fontSize:14,color:blue.ink},copy:{color:blue.ink,fontSize:12,lineHeight:18},track:{height:8,borderRadius:4,overflow:'hidden',backgroundColor:blue.paperBorder},fill:{height:8,backgroundColor:blue.secondary},retry:{...buttons.tile,minHeight:44,justifyContent:'center',alignItems:'center'},retryText:{...buttons.label,fontSize:12}});
