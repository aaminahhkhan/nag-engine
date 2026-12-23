import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {
  buildProfileTimezoneImpact,validLifeQuestTimezone,type CloudTimezoneReview,type ProfileTimezoneImpact,
  type ProjectCard,type ProtectedTime,type MedicationStore,type TimezoneImpact,
} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

const kindLabel:Record<TimezoneImpact['kind'],string>={'one-off':'One-time task',routine:'Routine',study:'Study session',protected:'Protected time'};
const effectLabel:Record<TimezoneImpact['effect'],string>={same:'No clock change','move-day':'Local date changes','clock-display':'Local clock changes','move-instant':'Alarm time changes','needs-review':'Needs review','date-only':'Date stays the same'};
const Action=({label,onPress,disabled=false,primary=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean})=>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,primary&&buttons.primary,disabled&&styles.disabled,pressed&&buttons.pressed]}>
    <Text style={buttons.label}>{label}</Text>
  </Pressable>;

export default function ProfileTimezoneReviewScreen({owner,currentZone,projects,protectedTimes,medication,localReady,onBack,onReview}:{
  owner:string;currentZone:string;projects:readonly ProjectCard[];protectedTimes:readonly ProtectedTime[];medication:MedicationStore;
  localReady:boolean;onBack:()=>void;onReview:(zone:string)=>Promise<CloudTimezoneReview>;
}){
  const [zone,setZone]=useState(currentZone);
  const [snapshot,setSnapshot]=useState<CloudTimezoneReview|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [shown,setShown]=useState(25);
  const generation=useRef(0),pending=useRef<number|null>(null);
  const candidate=zone.trim();
  const valid=validLifeQuestTimezone(candidate);
  let deviceZone='';try{deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone??'';}catch{}
  const choices=[...new Set([deviceZone,'Asia/Karachi','UTC','Europe/London','America/New_York','America/Los_Angeles'].filter(Boolean))];
  useEffect(()=>{
    setZone(currentZone);setSnapshot(null);setError('');pending.current=null;setBusy(false);generation.current++;
    return()=>{generation.current++;};
  },[owner,currentZone]);
  const change=(value:string)=>{generation.current++;setZone(value);setSnapshot(null);setError('');setShown(25);};
  const review=async()=>{
    if(pending.current!==null||!valid||candidate===currentZone)return;
    const request=++generation.current;pending.current=request;setBusy(true);setError('');setSnapshot(null);setShown(25);
    try{
      const result=await onReview(candidate);
      if(request===generation.current&&result.owner===owner&&result.profileZone===currentZone&&result.targetZone===candidate)setSnapshot(result);
    }catch(e){if(request===generation.current)setError(e instanceof Error?e.message:'Could not review this timezone. Nothing changed.');}
    finally{if(pending.current===request){pending.current=null;if(request===generation.current)setBusy(false);}}
  };
  let impact:ProfileTimezoneImpact|null=null;
  if(snapshot&&snapshot.owner===owner&&snapshot.profileZone===currentZone&&snapshot.targetZone===candidate){
    try{impact=buildProfileTimezoneImpact(snapshot,{projects,protectedTimes,medication,ready:localReady});}catch{}
  }
  const ordered=impact?[...impact.rows].sort((a,b)=>Number(b.effect==='needs-review')-Number(a.effect==='needs-review')||a.kind.localeCompare(b.kind)||a.title.localeCompare(b.title)):[];
  return <View style={styles.root}>
    <BlueHourHeader title="Time zone review" back={{label:'Settings',onPress:onBack}}/>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <Text style={styles.kicker}>PLAN BEFORE CHANGING</Text>
        <Text accessibilityRole="header" style={styles.title}>Which clock should LifeQuest use?</Text>
        <Text style={styles.body}>Your saved calendar is {currentZone}. Compare how a different zone would affect the dates and alarms you already planned.</Text>
        <Text style={styles.safety}>Review only. No reminder, calendar, reward, prayer or medication record is changed here.</Text>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Proposed time zone</Text>
        <View style={styles.options}>{choices.map(value=><Pressable accessibilityRole="button" accessibilityLabel={value===deviceZone?'Use device zone '+value:'Select time zone '+value}
          accessibilityState={{selected:candidate===value,disabled:busy}} key={value} disabled={busy} onPress={()=>change(value)}
          style={[styles.option,candidate===value&&buttons.selected]}>
          <Text style={buttons.label}>{value}{value===deviceZone?' (device)':''}</Text>
        </Pressable>)}</View>
        <TextInput accessibilityLabel="Proposed timezone" value={zone} onChangeText={change} editable={!busy} maxLength={100}
          autoCapitalize="none" autoCorrect={false} placeholder="Asia/Karachi" placeholderTextColor="#d3c8dd" style={styles.input}/>
        {!valid&&!!candidate&&<Text style={styles.warningText}>Enter a real IANA time zone, for example Europe/London.</Text>}
        {candidate===currentZone&&<Text style={styles.small}>Choose a different zone to compare.</Text>}
        <Action label={busy?'Reviewing saved plans…':'Review timezone impact'} primary disabled={busy||!valid||candidate===currentZone} onPress={()=>void review()}/>
      </View>
      {!!error&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{error}</Text>}
      {!!impact&&<View style={styles.card} testID="timezone-impact-review">
        <Text accessibilityRole="header" style={styles.heading}>Calendar comparison</Text>
        <View style={styles.clocks}>
          <View style={styles.clock}><Text style={styles.kicker}>SAVED</Text><Text style={styles.zone}>{impact.oldZone}</Text><Text style={styles.clockTime}>{impact.oldNow}</Text></View>
          <View style={styles.clock}><Text style={styles.kicker}>PROPOSED</Text><Text style={styles.zone}>{impact.targetZone}</Text><Text style={styles.clockTime}>{impact.newNow}</Text></View>
        </View>
        <Text style={styles.small}>Checked at the server's saved review instant. Reopen the review if your schedule changes.</Text>
        {!!impact.warnings.length&&<View style={styles.warningCard}>
          <Text accessibilityRole="header" style={styles.warningHeading}>Needs your attention</Text>
          {impact.warnings.map((message,i)=><Text key={i} style={styles.warningText}>{message}</Text>)}
        </View>}
        <Text accessibilityRole="header" style={styles.heading}>What would happen to your plans</Text>
        <Text style={styles.body}>One-time scheduled tasks retain their real instant. Routines, timed study and protected windows retain their local wall-clock labels, which can change their alarm instants. Untimed items retain their dates.</Text>
        <Text style={styles.small}>Recurring windows checked for 14 calendar days. All saved future one-offs and dated study sessions on this device are included unless the review reports a cap or unavailable data. Later DST transitions still need a check.</Text>
        {!ordered.length?<Text style={styles.small}>No relevant pending items were found in the available scope.</Text>:
          <Text style={styles.small}>Showing {Math.min(shown,ordered.length)} of {ordered.length} items</Text>}
        {ordered.slice(0,shown).map(item=><View key={item.kind+':'+item.id} testID={'timezone-impact-'+item.kind+'-'+item.id} style={styles.item}>
          <View style={styles.itemHeader}><Text style={styles.kicker}>{kindLabel[item.kind]}</Text><Text style={item.effect==='needs-review'?styles.flag:styles.small}>{effectLabel[item.effect]}</Text></View>
          <Text style={styles.itemTitle}>{item.title}</Text>
          <Text style={styles.body}>Before: {item.oldClock}</Text>
          <Text style={styles.body}>Proposed: {item.targetClock}</Text>
          {!!item.detail&&<Text style={styles.small}>{item.detail}</Text>}
        </View>)}
        {shown<ordered.length&&<Action label="Show more reviewed items" onPress={()=>setShown(n=>n+25)}/>}
        <View style={styles.divider}/>
        <Text accessibilityRole="header" style={styles.heading}>History and health</Text>
        <Text style={styles.body}>{impact.settledCount} completed/skipped task records and {impact.savedPrayerCount} saved current or later prayer windows are preserved. No XP, Coins or Trust change in this review.</Text>
        {!!impact.medicationZones.length?<>{impact.medicationZones.map(row=><Text key={row.zone} style={styles.small}>{row.count} medication {row.count===1?'schedule':'schedules'} pinned to {row.zone}</Text>)}</>:
          <Text style={styles.small}>{impact.localComplete?'No pinned medication schedules on this device.':'Medication schedule availability has not been verified.'}</Text>}
        <Text style={styles.small}>Medication alarms keep their original saved zones. A different device may have private local records not included here. Quiet hours remain the chosen wall-clock interval; daily reward history must remain anchored.</Text>
        <Text style={styles.safety}>A safe, reviewed calendar-transition save is not enabled yet. This comparison did not modify anything.</Text>
      </View>}
    </ScrollView>
  </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},
 content:{padding:12,gap:10,paddingBottom:30},
 hero:{backgroundColor:blue.violet,borderColor:blue.gold,borderWidth:1,borderRadius:10,padding:14,gap:8},
 card:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:10,padding:12,gap:9},
 kicker:{fontSize:11,fontWeight:'800',color:blue.gold,letterSpacing:.5},
 title:{color:blue.paper,fontSize:22,lineHeight:28,fontWeight:'900'},
 heading:{color:blue.paper,fontSize:18,fontWeight:'800'},
 body:{color:blue.cream,fontSize:14,lineHeight:20},
 small:{color:'#d3c8dd',fontSize:12,lineHeight:18},
 safety:{backgroundColor:blue.shadow,color:blue.paper,borderRadius:7,padding:10,fontSize:13,lineHeight:18,fontWeight:'700'},
 options:{flexDirection:'row',flexWrap:'wrap',gap:6},
 option:{...buttons.tile,minHeight:44,paddingHorizontal:9,justifyContent:'center'},
 action:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:7},
 input:{backgroundColor:blue.shadow,color:blue.paper,minHeight:44,borderRadius:7,borderColor:blue.tileBorder,borderWidth:1,paddingHorizontal:10},
 disabled:{opacity:.5},
 notice:{fontSize:13,lineHeight:18,color:'#efd7a7',backgroundColor:blue.shadow,padding:10,borderRadius:8},
 clocks:{flexDirection:'row',gap:7},clock:{flex:1,minWidth:0,backgroundColor:blue.shadow,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:9,gap:5},
 zone:{color:blue.paper,fontWeight:'800',fontSize:13},clockTime:{color:blue.gold,fontWeight:'800',fontSize:14,lineHeight:20},
 warningCard:{backgroundColor:'#f9e4c2',borderRadius:8,borderColor:'#b98766',borderWidth:1,padding:10,gap:6},
 warningHeading:{color:blue.ink,fontSize:15,fontWeight:'900'},warningText:{color:'#733743',fontSize:13,lineHeight:18,fontWeight:'600'},
 item:{backgroundColor:blue.shadow,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:10,gap:4},
 itemHeader:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:4},
 itemTitle:{color:blue.paper,fontSize:15,fontWeight:'800'},
 flag:{color:'#f5cc9e',fontWeight:'800',fontSize:12},
 divider:{height:1,backgroundColor:blue.tileBorder},
});
