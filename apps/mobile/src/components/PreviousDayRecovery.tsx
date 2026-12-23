import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,parseRecoverySnapshot,recoveryDays,recoveryStudy,recoveryTaskCounts,type ProjectCard,type RecoverySnapshot,type RecoveryStudy} from '@foundation/core';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {supabase} from '../lib/supabase';

export default function PreviousDayRecovery({owner,today,zone,cards,studyReady,onStudy,onTodayPlan,onActiveChange,initialOpen=false}:{
 owner:string;today:string;zone:string;cards:readonly ProjectCard[];studyReady:boolean;onStudy:(study:RecoveryStudy)=>void;onTodayPlan:()=>void;onActiveChange?:(active:boolean)=>void;initialOpen?:boolean;
}){
 const [open,setOpen]=useState(initialOpen),[index,setIndex]=useState(0),[reload,setReload]=useState(0);
 const [snapshot,setSnapshot]=useState<RecoverySnapshot|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const request=useRef(0);
 useEffect(()=>{onActiveChange?.(open);return()=>onActiveChange?.(false)},[open,onActiveChange]);
 const days=recoveryDays(today),day=days[index];
 // Identity, date and timezone are also checked on the server and in the
 // returned result. Older responses cannot populate another selected day.
 useEffect(()=>{
  setSnapshot(null);setError('');
  const generation=++request.current;
  if(!open||!day){setLoading(false);return;}
  setLoading(true);
  let active=true;
  const current=()=>active&&generation===request.current;
  void (async()=>{
   try{
    const client=supabase;if(!client)throw Error();
    const {data:auth,error:authError}=await client.auth.getSession();
    if(authError||auth.session?.user.id!==owner)throw Error();
    if(!current())return;
    const {data,error}=await client.rpc('recovery_day_snapshot',{expected_owner:owner,expected_zone:zone,requested_day:day});
    if(!current())return;
    if(error)throw Error();
    const result=parseRecoverySnapshot(data,owner,today,zone,day);
    if(!result)throw Error();
    const {data:after,error:afterError}=await client.auth.getSession();
    if(!current())return;
    if(afterError||after.session?.user.id!==owner)throw Error();
    setSnapshot(result);
   }catch{if(current())setError('Couldn’t confirm the saved records for that day. They were not changed.');}
   finally{if(current())setLoading(false);}
  })();
  return()=>{active=false;};
 },[owner,today,zone,day,open,reload]);
 const displayed=snapshot?.day===day?snapshot:null;
 const counts=displayed?recoveryTaskCounts(displayed.rows):null;
 const study=studyReady&&day?recoveryStudy(cards,day):null;
 const change=(next:number)=>{++request.current;setSnapshot(null);setError('');setIndex(next)};
 const [visible,setVisible]=useState(8),[studyVisible,setStudyVisible]=useState(8);
 useEffect(()=>{setVisible(8);setStudyVisible(8);},[day,open]);
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled}
  accessibilityState={{disabled}} onPress={action} style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={buttonArt.label}>{label}</Text></Pressable>;
 return <View style={styles.panel} testID="previous-day-recovery">
  <View style={styles.row}><Text accessibilityRole="header" style={styles.heading}>A fresh start</Text>
   {button(open?'Close previous day review':'Review a previous day',()=>{++request.current;setSnapshot(null);setOpen(v=>!v)},!day)}</View>
  <Text style={styles.copy}>A rough day doesn’t erase your progress. Look back only if it helps you.</Text>
  {open&&day&&<>
   <View style={styles.day}><Text style={styles.date}>{formatProjectDate(day)}{index===0?' · Yesterday':''}</Text><Text style={styles.copy}>{zone}</Text></View>
   <View style={styles.row}>{button('Earlier day',()=>change(index+1),index===days.length-1)}{button('Later day',()=>change(index-1),index===0)}{button('Refresh previous day',()=>{++request.current;setSnapshot(null);setReload(v=>v+1)},loading)}</View>
   {loading&&<View style={styles.row}><ActivityIndicator color={blue.ink}/><Text style={styles.copy}>Reading saved task records…</Text></View>}
   {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
   {displayed&&counts&&<View style={styles.card}>
    <Text style={styles.subheading}>Saved Agenda history</Text>
    <View style={styles.stats}>{([['Done',counts.done],['Left open',counts.pending],['Skipped',counts.skipped]] as const).map(([label,count])=><View style={styles.stat} key={label}><Text style={styles.number}>{count}</Text><Text style={styles.copy}>{label}</Text></View>)}</View>
    <Text style={styles.copy}>{displayed.closed?'This day is closed. Its history stays as saved.':'This view does not close the day or change any records.'}</Text>
    {!displayed.rows.length?<Text style={styles.copy}>No saved task entries for this date. That does not mean you had nothing to do.</Text>:<>
     <Text style={styles.copy}>Names are the current saved task names. Removed tasks may no longer have a name.</Text>
     {displayed.rows.slice(0,visible).map(row=><View key={row.id} style={styles.entry}>
      <Text style={styles.title}>{row.title??'Task no longer available'}</Text>
      <Text style={styles.copy}>{row.status==='done'?'Done':row.status==='skipped'?'Skipped':'Left open'}{row.kind==='routine'?' · Routine':row.kind==='one_off'?' · One-off':''}{row.unavailable?' · Archived/unavailable':''}</Text>
     </View>)}
     {displayed.rows.length>visible&&button('Show more saved tasks',()=>setVisible(v=>v+8))}
    </>}
   </View>}
   <View style={styles.card}>
    <Text style={styles.subheading}>Study on this device</Text>
    {!study?<Text style={styles.copy}>Study cards aren’t available right now. No estimate is shown.</Text>:<>
     <Text style={styles.copy}>{study.credited} min credited · {study.missed.length} unfinished study {study.missed.length===1?'block':'blocks'}</Text>
     {study.missed.slice(0,studyVisible).map(s=><View key={s.cardId+'/'+s.sessionId} style={styles.entry}>
      <Text style={styles.title}>{s.topic||s.title}</Text><Text style={styles.copy}>{s.title} · {s.minutes} min</Text>
      {button('Review study: '+(s.topic||s.title),()=>onStudy(s))}
     </View>)}
     {study.missed.length>studyVisible&&button('Show more missed study',()=>setStudyVisible(v=>v+8))}
    </>}
   </View>
   <View style={styles.card}><Text style={styles.subheading}>What now?</Text><Text style={styles.copy}>You don’t need to make up every missed task. Pick a realistic step for today, or keep the time for rest. Old tasks, rewards and reminders stay unchanged.</Text>
    {button('Plan or rest today',()=>{++request.current;setOpen(false);onTodayPlan()})}</View>
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:10},
 row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:7},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink,flexGrow:1},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},title:{fontSize:15,fontWeight:'700',color:blue.ink},subheading:{fontSize:15,color:blue.ink,fontWeight:'800'},
 button:{...buttonArt.tile,minHeight:44,justifyContent:'center',padding:8},disabled:{opacity:.5},
 day:{padding:9,backgroundColor:'#efe1c1',borderRadius:7,gap:3},date:{fontSize:17,fontWeight:'800',color:blue.ink},
 stats:{flexDirection:'row',gap:5},stat:{flex:1,alignItems:'center',justifyContent:'center',paddingVertical:7,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7},number:{fontSize:21,fontWeight:'800',color:blue.ink},
 card:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,gap:8,padding:10,backgroundColor:'#fff8e9'},entry:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:7,gap:5},
 error:{color:blue.ember,fontSize:14,fontWeight:'700'}
});
