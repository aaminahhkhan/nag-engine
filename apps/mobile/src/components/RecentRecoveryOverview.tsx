import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,profileDayKey,recentRecoveryDates,recentRecoverySummary,type ProjectCard,type RecentRecoveryScope,type RecoverySnapshot} from '@foundation/core';
import {readRecoveryDay} from '../lib/recoveryHistory';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as tone} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

export default function RecentRecoveryOverview({scope,owner,today,zone,cards,onDay,onRefresh,onToday}:{
 scope:RecentRecoveryScope;owner:string;today:string;zone:string;cards:readonly ProjectCard[]|null;
 onDay:(day:string)=>void;onRefresh:()=>void;onToday:()=>void;
}){
 const styles=usePaletteStyles(paletteStyles),buttons=usePaletteStyles(buttonArt);
 const live=useRef({owner,today,zone});live.current={owner,today,zone};
 const [read,setRead]=useState<{scope:RecentRecoveryScope;snapshots:RecoverySnapshot[];unverified:string[]}>();
 const same=(s:RecentRecoveryScope)=>s.owner===live.current.owner&&s.today===live.current.today&&s.zone===live.current.zone&&profileDayKey(new Date(),s.zone)===s.today;
 const valid=same(scope);
 useEffect(()=>{
  let active=true;
  const current=()=>active&&same(scope);
  setRead(undefined);
  if(!current())return ()=>{active=false};
  void (async()=>{
   const snapshots:RecoverySnapshot[]=[],unverified:string[]=[];
   // No automatic fetch of any other date. A failed date stays explicitly
   // unknown, never silently converted to zero or to a different date.
   for(const day of recentRecoveryDates(scope.today)){
    if(!current())return;
    try{snapshots.push(await readRecoveryDay(scope,day,current));}
    catch{if(!current())return;unverified.push(day);}
   }
   if(current())setRead({scope,snapshots,unverified});
  })();
  return()=>{active=false};
 },[scope,owner,today,zone]);
 const result=read?.scope===scope&&valid?read:undefined;
 const summary=recentRecoverySummary(result?.snapshots??[],scope.today,valid?cards:null);
 const button=(label:string,action:()=>void,primary=false,disabled=false,visibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={action}
  style={({pressed})=>[styles.action,primary&&buttons.primary,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{visibleLabel}</Text></Pressable>;
 return <View testID="recent-recovery-overview" style={styles.content}>
  <View style={styles.intro}><Text accessibilityRole="header" style={styles.heading}>A little perspective</Text>
   <Text style={styles.copy}>The last three days, not a list of things you owe. Choose one date only if looking back helps.</Text></View>
  {!valid?<View style={styles.warning}><Text accessibilityRole="alert" style={styles.warningText}>Your profile calendar or account changed. Open a fresh three-day review.</Text>{button('Open fresh recent days',onRefresh,true)}</View>:<>
   <View style={styles.next}><Text style={styles.heading}>Take today at your pace</Text><Text style={styles.copy}>Nothing was carried forward, scheduled, or marked. Rest is an option, too.</Text>{button('Plan or rest today',()=>{if(same(scope))onToday()},true)}</View>
   {!result?<View style={styles.loading}><ActivityIndicator color={blue.ink}/><Text style={styles.copy}>Checking three saved dates…</Text></View>:<>
    <Text style={styles.small}>{formatProjectDate(summary[2].day)} – {formatProjectDate(summary[0].day)} · {zone}</Text>
    {result.unverified.length>0&&<View style={styles.warning}><Text accessibilityRole="alert" style={styles.warningText}>Some dates could not be verified. No totals are guessed.</Text>{button('Retry recent days',onRefresh)}</View>}
    {summary.map(row=><View key={row.day} testID={'recent-recovery-'+row.day} style={styles.card}>
     <View style={styles.dateRow}><Text style={styles.date}>{formatProjectDate(row.day)}{row.day===summary[0].day?' · Yesterday':''}</Text>
      {row.task&&<Text style={styles.state}>{row.task.closed?'Closed':'Saved so far'}</Text>}</View>
     {!row.task?<Text style={styles.warningText}>Agenda records not verified.</Text>:row.task.done+row.task.pending+row.task.skipped===0?<Text style={styles.copy}>No saved task entries (not proof of an empty day).</Text>:<>
      <View style={styles.counters}>
       <View style={[styles.pill,styles.done]}><Text style={styles.doneText}>{row.task.done} done</Text></View>
       <View style={[styles.pill,styles.pending]}><Text style={styles.pendingText}>{row.task.pending} left open</Text></View>
       <View style={[styles.pill,styles.muted]}><Text style={styles.mutedText}>{row.task.skipped} skipped</Text></View>
      </View>
      {!!row.task.eligible&&<Text style={styles.small}>{row.task.eligible} one-off {row.task.eligible===1?'task':'tasks'} available for an optional carry-forward review.</Text>}
      {!!row.task.corrected&&<Text style={styles.small}>Original counts; personal corrections are in the dated detail.</Text>}
     </>}
     <Text style={styles.study}>{row.study?('Study on this device: '+row.study.credited+' min credited · '+row.study.unfinished+' unfinished'): 'Study records unavailable on this device.'}</Text>
     {button('Review '+formatProjectDate(row.day),()=>{if(same(scope))onDay(row.day)},false,false,row.task?'Review this date':'Try this date')}
    </View>)}
   </>}
  </>}
 </View>;
}
const paletteStyles=StyleSheet.create({
 content:{gap:10},intro:{gap:5},heading:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 small:{fontSize:12,lineHeight:17,color:blue.secondary},card:{borderRadius:9,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#fff8e9',padding:10,gap:7},
 dateRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:4},date:{fontSize:15,fontWeight:'800',color:blue.ink},state:{fontSize:12,color:blue.secondary,fontWeight:'700'},
 counters:{flexDirection:'row',flexWrap:'wrap',gap:5},pill:{borderWidth:1,borderRadius:6,paddingHorizontal:6,paddingVertical:4},done:{backgroundColor:tone.done.surface,borderColor:tone.done.border},doneText:{color:tone.done.ink,fontWeight:'700',fontSize:12},
 pending:{backgroundColor:tone.pending.surface,borderColor:tone.pending.border},pendingText:{color:tone.pending.ink,fontWeight:'700',fontSize:12},muted:{backgroundColor:tone.muted.surface,borderColor:tone.muted.border},mutedText:{color:tone.muted.ink,fontWeight:'700',fontSize:12},
 study:{fontSize:13,lineHeight:18,color:tone.care.ink},warning:{backgroundColor:tone.pending.surface,borderColor:tone.pending.border,borderWidth:1,borderRadius:8,padding:9,gap:7},warningText:{fontSize:13,lineHeight:18,color:tone.pending.ink,fontWeight:'700'},
 loading:{flexDirection:'row',gap:7,alignItems:'center'},action:{...buttonArt.tile,minHeight:44,justifyContent:'center',paddingHorizontal:10,paddingVertical:8},disabled:{opacity:.5},next:{backgroundColor:tone.care.surface,borderWidth:1,borderColor:tone.care.border,borderRadius:9,padding:10,gap:7}
});
