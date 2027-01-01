import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  buildProfileTimezoneImpact,validProfileTimezoneSelection,searchTimezoneCities,type CloudTimezoneReview,type ProfileTimezoneImpact,
  type ProjectCard,type ProtectedTime,type MedicationStore,type TimezoneImpact,
} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import TimezoneMatches from './TimezoneMatches';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics} from '../theme/visualSemantics';

const kindLabel:Record<TimezoneImpact['kind'],string>={'one-off':'One-time task',routine:'Routine',study:'Study session',protected:'Protected time'};
const effectLabel:Record<TimezoneImpact['effect'],string>={same:'No clock change','move-day':'Local date changes','clock-display':'Local clock changes','move-instant':'Actual time changes','needs-review':'Needs review','date-only':'Date stays the same'};
const blockerText:Record<string,string>={
  'developer-mode':'Real clock changes are disabled on the developer-test calendar.',
  'day-boundary':'Wait until the two zones have the same current local date.',
  'recent-change':'Wait 24 hours after the last verified clock change.',
  'day-history':'Today already has recorded work, rewards, trust or a closed day. Review on a fresh calendar day to preserve those records.',
  'prayer-window':'Existing current or still-open prayer windows must stay unchanged. A fresh day without saved windows is required; pause the tracker first if you intend to change zone.',
  'active-promise':'A date-linked promise is active. Resolve it before changing the calendar clock.',
  'active-lock':'A task lock or X break is still active. Wait for it to finish.',
  'active-focus':'A focus reward session is still active. Finish or cancel it first.',
  'scope':'The full calendar is too large for this safe review.',
  'unresolved-task':'A pending timed item is overdue, missing an alarm or has inconsistent clock data. Review it first.',
  'routine-cross-date':'An individually scheduled routine entry would fall on another date. Review it first.',
  'legacy-occurrence':'A one-time task has multiple saved occurrences. Resolve that history before changing zones.',
  'routine-clock':'A saved routine alarm would be missing, repeated or already past.',
  'routine-definition':'A recurring definition or its original start date needs review.',
  'routine-horizon':'One of the next 14 days has a missing, repeated or already-past routine clock.',
  'same-zone':'This is already the saved calendar zone.',profile:'Complete your profile first.',
};
const Action=({label,onPress,disabled=false,primary=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean})=>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,primary&&buttons.primary,disabled&&styles.disabled,pressed&&buttons.pressed]}>
    <Text style={buttons.label}>{label}</Text>
  </Pressable>;

export default function ProfileTimezoneReviewScreen({owner,currentZone,eveningReviewTime,morningReviewTime,projects,protectedTimes,medication,localReady,transitioning=false,onBack,onReview,onApply}:{
  owner:string;currentZone:string;eveningReviewTime?:string|null;morningReviewTime?:string|null;projects:readonly ProjectCard[];protectedTimes:readonly ProtectedTime[];medication:MedicationStore;
  localReady:boolean;transitioning?:boolean;onBack:()=>void;onReview:(zone:string)=>Promise<CloudTimezoneReview>;
  onApply?:(snapshot:CloudTimezoneReview,requestId:string)=>Promise<'applied'|'stale'|'blocked'|'unconfirmed'>;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  const [zone,setZone]=useState(currentZone);
  const [snapshot,setSnapshot]=useState<CloudTimezoneReview|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [shown,setShown]=useState(25);
  const [confirmed,setConfirmed]=useState(false);
  const [localRevision,setLocalRevision]=useState('');
  const [receiptNotice,setReceiptNotice]=useState('');
  const retry=useRef<{id:string;revision:string}|null>(null);
  const fingerprint=JSON.stringify([projects,protectedTimes,medication]);
  const latestLocal=useRef({fingerprint,projects,protectedTimes,medication,ready:localReady});
  latestLocal.current={fingerprint,projects,protectedTimes,medication,ready:localReady};
  const generation=useRef(0),pending=useRef<number|null>(null);
  const candidate=zone.trim();
  const valid=validProfileTimezoneSelection(candidate);
  const zoneInputRef=useRef<ComponentRef<typeof TextInput>>(null);
  const matches=useMemo(()=>candidate.length>=2&&!valid?searchTimezoneCities(candidate):null,[candidate,valid]);
  let deviceZone='';try{deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone??'';}catch{}
  const choices=[...new Set([deviceZone,'Asia/Karachi','UTC','Europe/London','America/New_York','America/Los_Angeles'].filter(validProfileTimezoneSelection))];
  useEffect(()=>{
    setZone(currentZone);setSnapshot(null);setError('');setConfirmed(false);setLocalRevision('');retry.current=null;pending.current=null;setBusy(false);generation.current++;
    return()=>{generation.current++;};
  },[owner,currentZone]);
  const change=(value:string)=>{generation.current++;setZone(value);setSnapshot(null);setError('');setReceiptNotice('');setConfirmed(false);retry.current=null;setShown(25);};
  const chooseZone=(value:string)=>{change(value);if(Platform.OS==='web')requestAnimationFrame(()=>zoneInputRef.current?.focus());else Keyboard.dismiss();};
  const review=async()=>{
    if(pending.current!==null||!valid||candidate===currentZone)return;
    const request=++generation.current;pending.current=request;setBusy(true);setError('');setReceiptNotice('');setSnapshot(null);setConfirmed(false);retry.current=null;setShown(25);
    try{
      const result=await onReview(candidate);
      if(request===generation.current&&result.owner===owner&&result.profileZone===currentZone&&result.targetZone===candidate){setSnapshot(result);setLocalRevision(latestLocal.current.fingerprint);}
    }catch(e){if(request===generation.current)setError(e instanceof Error?e.message:'Could not review this timezone. Nothing changed.');}
    finally{if(pending.current===request){pending.current=null;if(request===generation.current)setBusy(false);}}
  };
  let impact:ProfileTimezoneImpact|null=null;
  if(snapshot&&snapshot.owner===owner&&snapshot.profileZone===currentZone&&snapshot.targetZone===candidate){
    try{impact=buildProfileTimezoneImpact(snapshot,{projects,protectedTimes,medication,ready:localReady});}catch{}
  }
  const localUnchanged=localRevision===fingerprint;
  const canApply=!transitioning&&!!onApply&&!!snapshot?.applyAllowed&&!!impact?.cloudComplete&&!!impact?.localApplyAllowed&&localUnchanged;
  const apply=async()=>{
    if(!onApply||!snapshot||!canApply||!confirmed||busy||pending.current!==null)return;
    const request=++generation.current;pending.current=request;setBusy(true);setError('');
    const currentSnapshot=snapshot;
    try{
      // An uncertain write must retry the same exact request to recover its
      // receipt. Otherwise refresh server time and revision before writing.
      let fresh=currentSnapshot;
      if(retry.current?.revision!==currentSnapshot.reviewRevision){
        fresh=await onReview(candidate);
        if(request!==generation.current)return;
        const local=latestLocal.current;
        const latestImpact=buildProfileTimezoneImpact(fresh,{projects:local.projects,protectedTimes:local.protectedTimes,medication:local.medication,ready:local.ready});
        if(fresh.reviewRevision!==currentSnapshot.reviewRevision||!fresh.applyAllowed||!latestImpact.localApplyAllowed||local.fingerprint!==localRevision){
          setSnapshot(fresh);setLocalRevision(local.fingerprint);setConfirmed(false);retry.current=null;
          setError('The calendar or local plans changed. Review the updated comparison before saving.');return;
        }
        retry.current={id:Crypto.randomUUID(),revision:fresh.reviewRevision};
      }
      const outcome=await onApply(fresh,retry.current!.id);
      if(outcome==='applied'){
        setReceiptNotice('Time zone saved: '+fresh.targetZone+'. Review your prayer location before re-enabling prayer reminders. Open LifeQuest on other devices to refresh their alerts.');
        retry.current=null;setConfirmed(false);return;
      }
      if(request!==generation.current)return;
      if(outcome==='unconfirmed'){
        setError('Could not confirm the save. Retry this exact review to check its receipt, or refresh the saved profile.');
      }else{
        retry.current=null;setConfirmed(false);setSnapshot(null);
        setError('The calendar was not changed. Run a fresh review before saving.');
      }
    }catch{
      if(request===generation.current)setError('Could not confirm the change. The exact reviewed request is kept for retry.');
    }finally{
      if(pending.current===request){pending.current=null;if(request===generation.current)setBusy(false);}
    }
  };
  const ordered=impact?[...impact.rows].sort((a,b)=>Number(b.effect==='needs-review')-Number(a.effect==='needs-review')||a.kind.localeCompare(b.kind)||a.title.localeCompare(b.title)):[];
  return <View style={styles.root}>
    <BlueHourHeader title="Time zone review" back={{label:'Settings',onPress:()=>{if(!busy&&!transitioning)onBack();}}}/>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <Text style={styles.kicker}>PLAN BEFORE CHANGING</Text>
        <Text accessibilityRole="header" style={styles.title}>Which clock should LifeQuest use?</Text>
        <Text style={styles.body}>Your saved calendar is {currentZone}. Compare how a different zone would affect the dates and alarms you already planned.</Text>
        <Text style={styles.safety}>Comparing zones does not change your calendar. A separate confirmed save is required.</Text>
        {!!morningReviewTime&&<Text style={styles.body}>Your optional morning check-in stays at {morningReviewTime.slice(0,5)} local time in the saved zone. It is an in-app invitation, not an alarm.</Text>}
        {!!eveningReviewTime&&<Text style={styles.body}>Your optional evening review stays at {eveningReviewTime.slice(0,5)} local time in the saved zone. It is an in-app check-in, not an alarm.</Text>}
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Proposed time zone</Text>
        <TextInput ref={zoneInputRef} accessibilityLabel="Proposed timezone" value={zone} onChangeText={change} editable={!busy&&!transitioning} maxLength={100}
          autoCapitalize="none" autoCorrect={false} placeholder="City, country or Asia/Karachi" placeholderTextColor="#d3c8dd" style={styles.input}/>
        {!matches?.total&&<View style={styles.options}>{choices.map(value=><Pressable accessibilityRole="button" accessibilityLabel={value===deviceZone?'Use device zone '+value:'Select time zone '+value}
          accessibilityState={{selected:candidate===value,disabled:busy||transitioning}} key={value} disabled={busy||transitioning} onPress={()=>change(value)}
          style={[styles.option,candidate===value&&buttons.selected]}>
          <Text style={buttons.label}>{value}{value===deviceZone?' (device)':''}</Text>
        </Pressable>)}</View>}
        {!!matches&&<TimezoneMatches results={matches} disabled={busy||transitioning} onChoose={chooseZone}/>}
        {!valid&&!!candidate&&!matches?.total&&<Text style={styles.notice}>Choose a matching city or enter an exact time zone, for example Europe/London.</Text>}
        {candidate===currentZone&&<Text style={styles.small}>Choose a different zone to compare.</Text>}
        <Action label={busy?'Reviewing saved plans…':'Review timezone impact'} primary disabled={busy||transitioning||!valid||candidate===currentZone} onPress={()=>void review()}/>
      </View>
      {!!receiptNotice&&<Text accessibilityLiveRegion="polite" style={styles.safety}>{receiptNotice}</Text>}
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
        <Text style={styles.body}>One-time scheduled tasks and fixed exam sittings retain their real instants. Saved prayer breaks stay pinned. Routines, timed study and other protected windows keep their local clock labels, which can change alarm instants. Untimed items keep their dates.</Text>
        <Text style={styles.small}>Recurring windows checked for 14 calendar days. All saved future one-offs and dated study sessions on this device are included unless the review reports a cap or unavailable data. Later DST transitions still need a check.</Text>
        {!ordered.length?<Text style={styles.small}>No relevant pending items were found in the available scope.</Text>:
          <Text style={styles.small}>Showing {Math.min(shown,ordered.length)} of {ordered.length} items</Text>}
        {ordered.slice(0,shown).map(item=>{
          const tone=item.effect==='needs-review'?visualSemantics.pending:item.pinnedKind==='exam'?visualSemantics.deadline:item.pinnedKind==='prayer'?visualSemantics.prayer:item.kind==='protected'?visualSemantics.care:item.kind==='one-off'?visualSemantics.muted:visualSemantics.plan;
          const ink={color:tone.ink};
          const label=item.pinnedKind==='exam'?'Fixed exam sitting':item.pinnedKind==='prayer'?'Pinned prayer break':kindLabel[item.kind];
          return <View key={item.kind+':'+item.id} testID={'timezone-impact-'+item.kind+'-'+item.id} style={[styles.item,{backgroundColor:tone.surface,borderColor:tone.border}]}>
            <View style={styles.itemHeader}><Text style={[styles.kicker,ink]}>{label}</Text><Text style={[item.effect==='needs-review'?styles.flag:styles.small,ink]}>{effectLabel[item.effect]}</Text></View>
            <Text style={[styles.itemTitle,ink]}>{item.title}</Text>
            <View style={styles.itemClocks}>
              <Text style={[styles.body,ink]}>Before: {item.oldClock}</Text>
              <Text style={[styles.body,ink]}>Proposed: {item.targetClock}</Text>
            </View>
            {!!item.detail&&<Text style={[styles.small,ink]}>{item.detail}</Text>}
          </View>;
        })}
        {shown<ordered.length&&<Action label="Show more reviewed items" onPress={()=>setShown(n=>n+25)}/>}
        <View style={styles.divider}/>
        <Text accessibilityRole="header" style={styles.heading}>History and health</Text>
        <Text style={styles.body}>{impact.settledCount} completed/skipped task records and {impact.savedPrayerCount} saved current or later prayer windows are preserved. No XP, Coins or Trust change in this review.</Text>
        {!!impact.medicationZones.length?<>{impact.medicationZones.map(row=><Text key={row.zone} style={styles.small}>{row.count} medication {row.count===1?'schedule':'schedules'} pinned to {row.zone}</Text>)}</>:
          <Text style={styles.small}>{impact.localComplete?'No pinned medication schedules on this device.':'Medication schedule availability has not been verified.'}</Text>}
        <Text style={styles.small}>Medication alarms keep their original saved zones. A different device may have private local records not included here. Quiet hours remain the chosen wall-clock interval; daily reward history must remain anchored.</Text>
        {snapshot?.applyAllowed===undefined||!onApply?<Text style={styles.safety}>A safe, reviewed calendar-transition save is not enabled yet. This comparison did not modify anything.</Text>:<>
          <Text accessibilityRole="header" style={styles.heading}>Save reviewed calendar</Text>
          {!!snapshot.applyBlockers?.length&&<View style={styles.warningCard}>
            <Text style={styles.warningHeading}>Not safe to change yet</Text>
            {snapshot.applyBlockers.map(code=><Text key={code} style={styles.warningText}>{blockerText[code]??'A saved calendar condition requires another review.'}</Text>)}
          </View>}
          {!localUnchanged&&<Text style={styles.notice}>Local plans changed. Review the comparison again before saving.</Text>}
          {!impact.localApplyAllowed&&<Text style={styles.notice}>Resolve the local items needing review before changing the calendar.</Text>}
          <Text style={styles.safety}>A save preserves earned history, pinned exam times and medication clocks, changes eligible task and study alarms, and pauses prayer reminders until you review the location. Open LifeQuest on every device after changing its calendar.</Text>
          <Pressable accessibilityRole="checkbox" accessibilityLabel="Confirm reviewed timezone change" accessibilityState={{checked:confirmed,disabled:!canApply||busy}}
            disabled={!canApply||busy} onPress={()=>setConfirmed(value=>!value)} style={[styles.check,confirmed&&buttons.selected,!canApply&&styles.disabled]}>
            <Text style={buttons.label}>{confirmed?'✓ ':'○ '}I reviewed these changes and want to use the proposed clock.</Text>
          </Pressable>
          <Action label={busy?'Checking and saving…':retry.current?'Retry exact reviewed save':'Save reviewed timezone'} onPress={()=>void apply()} disabled={!canApply||!confirmed||busy} primary/>
        </>}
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
 check:{...buttons.tile,minHeight:44,padding:10,justifyContent:'center'},
 disabled:{opacity:.5},
 notice:{fontSize:13,lineHeight:18,color:'#efd7a7',backgroundColor:blue.shadow,padding:10,borderRadius:8},
 clocks:{flexDirection:'row',gap:7},clock:{flex:1,minWidth:0,backgroundColor:blue.shadow,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:9,gap:5},
 zone:{color:blue.paper,fontWeight:'800',fontSize:13},clockTime:{color:blue.gold,fontWeight:'800',fontSize:14,lineHeight:20},
 warningCard:{backgroundColor:'#f9e4c2',borderRadius:8,borderColor:'#b98766',borderWidth:1,padding:10,gap:6},
 warningHeading:{color:blue.ink,fontSize:15,fontWeight:'900'},warningText:{color:'#733743',fontSize:13,lineHeight:18,fontWeight:'600'},
 item:{backgroundColor:blue.shadow,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:10,gap:4},
 itemHeader:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:4},
 itemTitle:{color:blue.paper,fontSize:15,fontWeight:'800'},itemClocks:{gap:2,marginVertical:2},
 flag:{color:'#f5cc9e',fontWeight:'800',fontSize:12},
 divider:{height:1,backgroundColor:blue.tileBorder},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
