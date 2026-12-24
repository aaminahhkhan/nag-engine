import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,parseProgressHistory,progressHistoryDays,progressWindows,summarizeProgress,localProgressHistory,readDailyReviews,type DailyReviewEntry,type ProgressHistory,type ProgressWindow,type ProjectCard} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import AsyncStorage from '../lib/accountStorage';
import {supabase} from '../lib/supabase';
import BlueHourHeader from './BlueHourHeader';
import WalletHistoryPanel from './WalletHistoryPanel';
import StreakGracePanel from './StreakGracePanel';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

const rangeLabels:Record<ProgressWindow,string>={7:'7 days',14:'14 days',30:'30 days'};
export default function ProgressJournalScreen({owner,today,zone,profileReady,userState,cards,studyReady,onHome,onCards,onRecovery}:{
 owner:string;today:string;zone:string;profileReady:boolean;userState:UserStateData|null;cards:readonly ProjectCard[];studyReady:boolean;
 onHome:()=>void;onCards:()=>void;onRecovery:()=>void;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [windowDays,setWindowDays]=useState<ProgressWindow>(7),[reload,setReload]=useState(0),
  [snapshot,setSnapshot]=useState<ProgressHistory|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),
  [localReviews,setLocalReviews]=useState<{owner:string;entries:DailyReviewEntry[]}|null>(null),[localError,setLocalError]=useState('');
 const serial=useRef(0);
 useEffect(()=>{
  const id=++serial.current;let active=true;
  const current=()=>active&&serial.current===id;
  setSnapshot(null);setError('');
  if(!profileReady){setBusy(false);return()=>{active=false;};}
  setBusy(true);
  void(async()=>{
   try{
    const client=supabase;if(!client)throw Error('No connection');
    const before=await client.auth.getSession();if(!current())return;
    if(before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
    const {data,error}=await client.rpc('progress_history_snapshot',{expected_owner:owner,expected_zone:zone,expected_today:today,window_days:windowDays});
    if(!current())return;
    if(error)throw error;
    const parsed=parseProgressHistory(data,owner,today,zone,windowDays);if(!parsed)throw Error('Unverified progress');
    const after=await client.auth.getSession();if(!current())return;
    if(after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
    setSnapshot(parsed);
   }catch{if(current())setError('Couldn’t verify your saved Agenda history. Nothing changed. You can try again.');}
   finally{if(current())setBusy(false);}
  })();
  return()=>{active=false;};
 },[owner,today,zone,windowDays,profileReady,reload]);
 useEffect(()=>{
  let active=true;setLocalReviews(null);setLocalError('');
  void AsyncStorage.getItem('@lifequest/day-reviews/v1/'+owner).then(raw=>{
   if(!active)return;setLocalReviews({owner,entries:readDailyReviews(raw)});
  }).catch(()=>{if(active)setLocalError('Your saved energy check-ins could not be opened.');});
  return()=>{active=false;};
 },[owner,reload]);
 // Never paint a stale response under a different range, account or day.
 const visible=snapshot?.owner===owner&&snapshot.today===today&&snapshot.zone===zone&&snapshot.window===windowDays&&profileReady?snapshot:null;
 const total=visible?summarizeProgress(visible.days):null;
 const days=progressHistoryDays(today,windowDays),reviews=localReviews?.owner===owner?localReviews.entries:[];
 const local=localProgressHistory(studyReady?cards:[],reviews,days),localByDay=new Map(local.map(d=>[d.day,d]));
 const max=Math.max(1,...(visible?.days??[]).map(d=>d.done+d.pending+d.skipped));
 const totalStudy=local.reduce((n,d)=>n+d.studyMinutes,0),totalFocus=local.reduce((n,d)=>n+d.focusTimerMinutes,0);
 const action=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
  style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const metric=(label:string,value:number|string)=><View key={label} style={styles.metric}><Text style={styles.metricNumber}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>;
 return <View style={styles.root} testID="progress-journal">
  <BlueHourHeader title="Progress journal" back={{label:'Home',onPress:onHome}} action={{label:'Refresh',onPress:()=>setReload(v=>v+1),disabled:busy||!profileReady}}/>
  <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
   <View style={styles.hero}><Text style={styles.kicker}>YOUR JOURNEY</Text><Text accessibilityRole="header" style={styles.heroTitle}>Your progress</Text>
    <Text style={styles.heroCopy}>At your pace. Empty days don’t erase what you've earned.</Text>
    <View style={styles.rangeRow}>{progressWindows.map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={rangeLabels[n]} aria-checked={windowDays===n}
      accessibilityState={{checked:windowDays===n}} onPress={()=>setWindowDays(n)} style={[styles.range,windowDays===n&&buttons.selected]}>
      <Text style={windowDays===n?buttons.selectedLabel:buttons.label}>{rangeLabels[n]}</Text></Pressable>)}</View>
    <Text style={styles.heroCopy}>{days.length?formatProjectDate(days[0])+' – '+formatProjectDate(today):'Calendar not ready'} · {zone}</Text>
   </View>
   {!!userState&&<View style={styles.card}><Text accessibilityRole="header" style={styles.title}>Current saved progression</Text>
    <View style={styles.metrics}>{metric('Level',userState.level)}{metric('Total XP',userState.xp_total)}{metric('Wallet Coins',userState.coins)}{metric('Trust',userState.trust)}</View>
    <Text style={styles.copy}>Current streak {userState.streak_current} · Best {userState.streak_best}. This balance is distinct from task credits below.</Text></View>}
   <StreakGracePanel owner={owner} day={today} zone={zone} mode="progress" ready={profileReady&&!!userState} refreshKey={String(reload)}/>
   <View style={styles.card} testID="progress-agenda-summary">
    <Text accessibilityRole="header" style={styles.title}>Agenda records</Text>
    <Text style={styles.copy}>Saved task statuses on their scheduled calendar days. Includes archived entries; no judgment about days without saved records.</Text>
    {!profileReady?<Text style={styles.copy}>Waiting for your profile calendar.</Text>:busy?<View style={styles.row}><ActivityIndicator color={blue.violet}/><Text style={styles.copy}>Opening saved history…</Text></View>:null}
    {!!error&&<><Text accessibilityRole="alert" style={styles.error}>{error}</Text>{action('Retry history',()=>setReload(n=>n+1),busy)}</>}
    {total&&<>
     <View style={styles.metrics}>{metric('Checked',total.done)}{metric('Left open',total.pending)}{metric('Skipped',total.skipped)}</View>
     <View style={styles.metrics}>{metric('Task XP credited',total.taskXP)}{metric('Task Coins credited',total.taskCoins)}</View>
     <Text style={styles.copy}>{total.daysWithEntries} of {windowDays} days have saved Agenda entries. Credits reflect saved completed task rows only, not gifts, purchases or any other wallet movement.</Text>
    </>}
   </View>
   <View style={styles.card} testID="progress-local-summary"><Text accessibilityRole="header" style={styles.title}>Study & focus</Text>
    {studyReady?<><View style={styles.metrics}>{metric('Study min logged',totalStudy)}{metric('Finished timer min',totalFocus)}</View>
     <Text style={styles.copy}>Device-local records, including completed cards. Finished timers and study credits may describe the same time, so they are never added together.</Text></>:<Text style={styles.copy}>Your saved study records could not be opened yet.</Text>}
    {!!localError&&<Text style={styles.error}>{localError}</Text>}
    {action('Open study and learning cards',onCards)}
   </View>
   <WalletHistoryPanel key={owner} owner={owner} zone={zone}/>
   {!!visible&&<View style={styles.card}><Text accessibilityRole="header" style={styles.title}>Day by day</Text>
    <View style={styles.legend}><Text style={styles.legendText}><Text style={styles.dotDone}>■ </Text>Checked</Text><Text style={styles.legendText}><Text style={styles.dotPending}>■ </Text>Left open</Text><Text style={styles.legendText}><Text style={styles.dotSkipped}>■ </Text>Skipped</Text></View>
    {visible.days.slice().reverse().map(d=>{
     const localDay=localByDay.get(d.day);
     return <View style={styles.day} key={d.day} testID={'progress-day-'+d.day}>
      <View style={styles.dayTop}><Text style={styles.date}>{formatProjectDate(d.day)}{d.day===today?' · Today':''}</Text>{d.closed&&<Text style={styles.closed}>Closed</Text>}</View>
      <View style={styles.bar} accessibilityLabel={d.done+' checked, '+d.pending+' left open, '+d.skipped+' skipped'}>
       {!!d.done&&<View style={[styles.doneBar,{width:`${d.done/max*100}%`}]}/>}
       {!!d.pending&&<View style={[styles.pendingBar,{width:`${d.pending/max*100}%`}]}/>}
       {!!d.skipped&&<View style={[styles.skippedBar,{width:`${d.skipped/max*100}%`}]}/>}
      </View>
      <Text style={styles.copy}>{d.done+d.pending+d.skipped?d.done+' checked · '+d.pending+' left open · '+d.skipped+' skipped':'No saved Agenda entries'}</Text>
      {!!(d.taskXP||d.taskCoins)&&<Text style={styles.copy}>Task credit: {d.taskXP} XP · {d.taskCoins} Coins</Text>}
      {studyReady&&!!localDay&&(localDay.studyMinutes>0||localDay.focusTimerMinutes>0)&&<Text style={styles.copy}>{localDay.studyMinutes} min studied · {localDay.focusTimerMinutes} min finished timer (local)</Text>}
      {!!localDay?.energy&&<Text style={styles.copy}>Energy: {localDay.energy.value} · saved {localDay.energy.stage} check-in</Text>}
     </View>;
    })}
    {action('Review a previous day in Agenda',onRecovery)}
   </View>}
   {!visible&&(studyReady||!!localReviews)&&local.some(d=>d.studyMinutes||d.focusTimerMinutes||d.energy)&&<View style={styles.card}><Text accessibilityRole="header" style={styles.title}>Device-local entries</Text>
    {local.filter(d=>d.studyMinutes||d.focusTimerMinutes||d.energy).slice().reverse().map(d=><View style={styles.day} key={d.day}>
     <Text style={styles.date}>{formatProjectDate(d.day)}</Text>{studyReady&&<Text style={styles.copy}>{d.studyMinutes} min studied · {d.focusTimerMinutes} min finished timer</Text>}{!!d.energy&&<Text style={styles.copy}>Energy: {d.energy.value} · {d.energy.stage} check-in</Text>}</View>)}
   </View>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:12,paddingBottom:26,gap:10},
 hero:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12,padding:12,gap:7},
 kicker:{color:blue.gold,fontWeight:'800',fontSize:11,letterSpacing:1.2},heroTitle:{fontSize:22,color:blue.paper,fontWeight:'800'},heroCopy:{color:blue.cream,fontSize:13,lineHeight:19},
 rangeRow:{flexDirection:'row',flexWrap:'wrap',gap:6},range:{...buttons.tile,padding:8,minHeight:44,justifyContent:'center',alignItems:'center',flex:1,minWidth:72},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},title:{fontSize:18,color:blue.ink,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},
 metrics:{flexDirection:'row',flexWrap:'wrap',gap:6},metric:{flexGrow:1,flexBasis:98,minWidth:86,backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,alignItems:'center'},
 metricNumber:{fontSize:23,color:blue.ink,fontWeight:'800',fontVariant:['tabular-nums']},metricLabel:{fontSize:12,color:blue.secondary,fontWeight:'700',textAlign:'center'},row:{flexDirection:'row',gap:8,alignItems:'center'},
 button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},error:{color:blue.ember,fontWeight:'700',lineHeight:19},
 legend:{flexDirection:'row',gap:8,flexWrap:'wrap'},legendText:{color:blue.ink,fontSize:12},dotDone:{color:'#756099'},dotPending:{color:'#9a8b72'},dotSkipped:{color:'#a86a6b'},
 day:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:9,gap:4},dayTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},date:{color:blue.ink,fontWeight:'800',fontSize:14},closed:{fontSize:11,fontWeight:'700',color:blue.secondary,backgroundColor:'#eadfbd',borderRadius:5,padding:4},
 bar:{height:9,borderRadius:5,backgroundColor:'#e5dac4',overflow:'hidden',flexDirection:'row'},doneBar:{backgroundColor:'#756099'},pendingBar:{backgroundColor:'#9a8b72'},skippedBar:{backgroundColor:'#a86a6b'}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
