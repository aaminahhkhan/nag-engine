import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {AppState,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  createMedicationReminder,latestMedicationOutcome,recordMedicationOutcome,resolveMedicationTargetAt,medicationReminderStatus,setMedicationReminderActive,
  medicationDateForReminder,medicationDateInZone,medicationZone,reviewMedicationSchedule,medicationOccursOn,medicationRepeatLabel,firstMedicationDate,appendMedicationReminder,validLifeQuestTimezone,replaceMedicationReminder,
  validateMedicationInput,profileDayKey,medicationHistoryRange,medicationHistoryRecords,matchingPrivateOutcomeSlots,type MedicationHistoryFilter,type ProgressWindow,type ChatPrivateReminderSeed,type MedicationInput,type MedicationOutcome,type MedicationReminder,type MedicationStore,
} from '@foundation/core';
import type {useMedicationLog} from '../lib/useMedicationLog';
import {cancelMedicationSnooze,scheduleMedicationSnooze,requestNotificationPermissions,type MedicationNotificationTarget} from '../lib/notifications';
import BlueHourHeader from './BlueHourHeader';
import MedicationQueueReview from './MedicationQueueReview';
import QuestArtBadge from './QuestArtBadge';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import FocusedSectionTabs from './FocusedSectionTabs';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';

type MedicationView='today'|'schedules'|'history';
type ScheduleFilter='all'|'current'|'inactive';
const scheduleFilters=[{id:'all',label:'All'},{id:'current',label:'Active & future'},{id:'inactive',label:'Paused & ended'}] as const;
const recordTone=(value:MedicationOutcome|undefined)=>value==='taken'?semantic.done:value==='not_sure'?semantic.pending:value==='snoozed'?semantic.plan:semantic.muted;
const scheduleTone=(value:string)=>value==='active'?semantic.care:value==='scheduled'?semantic.plan:value==='unavailable'?semantic.pending:semantic.muted;
const toneSurface=(tone:ReturnType<typeof recordTone>|ReturnType<typeof scheduleTone>)=>({backgroundColor:tone.surface,borderColor:tone.border});

const medSections=[{id:'today',label:'Today',accessibleLabel:'Today’s reminders'},{id:'schedules',label:'Schedules',accessibleLabel:'Saved schedules'},{id:'history',label:'History',accessibleLabel:'Correction history'}] as const;
const weekDays=[{day:1,label:'Mon',full:'Monday'},{day:2,label:'Tue',full:'Tuesday'},{day:3,label:'Wed',full:'Wednesday'},{day:4,label:'Thu',full:'Thursday'},{day:5,label:'Fri',full:'Friday'},{day:6,label:'Sat',full:'Saturday'},{day:0,label:'Sun',full:'Sunday'}] as const;
const blank=(today:string):MedicationInput=>({name:'',dose:'',unit:'',instructions:'',times:[''],
  startDate:today,endDate:null,source:''});
const outcomes:{value:MedicationOutcome;label:string}[]=[
  {value:'taken',label:'Taken'},{value:'skipped',label:'Skipped'},
  {value:'snoozed',label:'Snoozed'},{value:'not_sure',label:'Not sure'},
];
const outcomeLabel=(value:MedicationOutcome)=>outcomes.find(item=>item.value===value)?.label??value;

function Action({label,displayLabel,onPress,disabled=false,primary=false,danger=false,centered=false,recorded,outcome}:{label:string;displayLabel?:string;onPress:()=>void;disabled?:boolean;primary?:boolean;danger?:boolean;centered?:boolean;recorded?:boolean;outcome?:MedicationOutcome}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  const tone=recordTone(outcome);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={recorded===undefined?undefined:{selected:recorded}} aria-pressed={recorded} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,primary&&styles.primary,outcome!==undefined&&styles.outcomeAction,recorded&&[toneSurface(tone),{borderBottomColor:tone.ink}],danger&&styles.dangerAction,centered&&styles.centeredAction,disabled&&styles.disabled,pressed&&buttons.pressed]}>
    <Text style={danger?styles.dangerText:recorded?[styles.recordedText,{color:tone.ink}]:outcome!==undefined?styles.outcomeText:styles.actionText}>{recorded?'✓ ':''}{displayLabel??label}</Text>
  </Pressable>;
}

export default function MedicationScreen({log,today,timeZone,target,onHome,onShowToday,onOpenCare,backLabel='Home',profileReady=true,owner,chatSeed:incomingSeed,onChatSaved}:{
  owner?:string;chatSeed?:ChatPrivateReminderSeed;onChatSaved?:()=>void;
  log:ReturnType<typeof useMedicationLog>;today:string;timeZone:string;target?:MedicationNotificationTarget;onHome:()=>void;backLabel?:string;onShowToday?:()=>void;onOpenCare?:()=>void;profileReady?:boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);

  const historySeed=incomingSeed?.intent.kind==='history'?incomingSeed:undefined;
  const outcomeSeed=incomingSeed?.intent.kind==='outcome'?incomingSeed:undefined;
  const chatSeed=historySeed||outcomeSeed?undefined:incomingSeed;
  const initialFilter:MedicationHistoryFilter=incomingSeed?.intent.kind==='history'?incomingSeed.intent.filter:{kind:'all'};
  const [editing,setEditing]=useState(!!chatSeed),[showDetails,setShowDetails]=useState(false);
  const [scheduleFilter,setScheduleFilter]=useState<ScheduleFilter>('all');
  const [section,setSection]=useState<MedicationView>(historySeed?'history':'today'),[historyLimit,setHistoryLimit]=useState(20),[leave,setLeave]=useState(false);
  const [historyFilter,setHistoryFilter]=useState<MedicationHistoryFilter>(initialFilter),[dateEntry,setDateEntry]=useState(false),[historyDate,setHistoryDate]=useState(initialFilter.kind==='date'?initialFilter.date:today),[historyError,setHistoryError]=useState('');
  const historyRange=medicationHistoryRange(historyFilter);
  const historyScopeValid=!historySeed||historySeed.owner===owner&&historySeed.day===today&&historySeed.zone===timeZone&&profileDayKey(new Date(),timeZone)===today&&(initialFilter.kind==='all'||!!medicationHistoryRange(initialFilter));
  const chooseHistoryFilter=(filter:MedicationHistoryFilter)=>{if(JSON.stringify(filter)===JSON.stringify(historyFilter)){setDateEntry(false);setHistoryError('');return;}setHistoryFilter(filter);setHistoryLimit(20);setDateEntry(false);setHistoryError('');};
  const applyHistoryDate=()=>{const filter:MedicationHistoryFilter={kind:'date',date:historyDate.trim()};if(!medicationHistoryRange(filter)){setHistoryError('Enter a valid date as YYYY-MM-DD.');return;}chooseHistoryFilter(filter);};
  const [form,setForm]=useState<MedicationInput>(()=>chatSeed?.intent.kind==='clarify'?{...blank(''),days:[]}:{...blank(today),...(chatSeed?.intent.kind==='draft'?chatSeed.intent.prefill:{})});
  const [formZone,setFormZone]=useState(chatSeed?.zone??timeZone);
  const [replacement,setReplacement]=useState<{source:MedicationReminder;store:MedicationStore;owner:string;day:string;zone:string}|null>(null);
  const [replacementPreview,setReplacementPreview]=useState<MedicationReminder|null>(null);
  const [reviewSaving,setReviewSaving]=useState(false),saveLock=useRef(false),mounted=useRef(true);
  const scope=useRef({owner,today,timeZone,store:log.store,ready:log.ready,profileReady,form,formZone,replacement,replacementPreview});scope.current={owner,today,timeZone,store:log.store,ready:log.ready,profileReady,form,formZone,replacement,replacementPreview};
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),30000);const sub=AppState.addEventListener('change',state=>{if(state==='active')setNow(new Date());});return()=>{clearInterval(timer);sub.remove();};},[]);
  const [validation,setValidation]=useState('');
  const [actionNotice,setActionNotice]=useState('');
  const askAlerts=async()=>{
    if(Platform.OS==='web')return;
    try{await requestNotificationPermissions();}catch{}
    log.refreshAlerts();
  };
  const [historyTarget,setHistoryTarget]=useState<MedicationNotificationTarget>();
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const selected=target&&(!target.owner||target.owner===log.owner)?target:historyTarget;
  const [outcomeVerified,setOutcomeVerified]=useState(false);
  const [outcomeRefused,setOutcomeRefused]=useState(false);
  const outcomeScope=()=>!!outcomeSeed&&mounted.current&&scope.current.owner===outcomeSeed.owner&&scope.current.today===outcomeSeed.day&&scope.current.timeZone===outcomeSeed.zone&&scope.current.store===outcomeSeed.store&&scope.current.ready&&scope.current.profileReady&&profileDayKey(new Date(),outcomeSeed.zone)===outcomeSeed.day;
  useEffect(()=>{
    if(!outcomeSeed)return;
    let active=true;
    void log.verifyCurrent(outcomeSeed.store).then(ok=>{if(active){setOutcomeVerified(ok&&outcomeScope());if(!ok||!outcomeScope())setOutcomeRefused(true);}});
    return()=>{active=false;};
  },[outcomeSeed]);
  const outcomeCurrent=!!outcomeSeed&&outcomeVerified&&!outcomeRefused&&outcomeScope();
  const outcomeMatches=outcomeCurrent&&outcomeSeed?.intent.kind==='outcome'?matchingPrivateOutcomeSlots(outcomeSeed.store,outcomeSeed.intent.lookup,now,timeZone):[];
  const sameSlot=(a:MedicationNotificationTarget,b:MedicationNotificationTarget)=>a.reminderId===b.reminderId&&a.scheduledDate===b.scheduledDate&&a.scheduledTime===b.scheduledTime;
  const outcomeTargetCurrent=(exact:MedicationNotificationTarget)=>outcomeScope()&&outcomeVerified&&!outcomeRefused&&!!outcomeSeed&&outcomeSeed.intent.kind==='outcome'&&matchingPrivateOutcomeSlots(outcomeSeed.store,outcomeSeed.intent.lookup,new Date(),outcomeSeed.zone).some(match=>sameSlot(match,exact));
  useEffect(()=>{if(selected){scroll.current?.scrollTo({y:0,animated:false});setActionNotice('');}},[selected?.reminderId,selected?.scheduledDate,selected?.scheduledTime]);
  useEffect(()=>{if(target)setHistoryTarget(undefined);},[target]);
  const sameNames=useMemo(()=>{const groups=new Map<string,string[]>();for(const r of log.store.reminders){const key=r.name.trim().toLocaleLowerCase();const ids=groups.get(key);if(ids)ids.push(r.id);else groups.set(key,[r.id]);}return groups;},[log.store.reminders]);
  const nameFor=(reminder:MedicationReminder)=>{const ids=sameNames.get(reminder.name.trim().toLocaleLowerCase())??[];return reminder.name+(ids.length>1?' · reminder '+(ids.indexOf(reminder.id)+1):'');};
  const localDay=(reminder:MedicationReminder)=>medicationDateForReminder(reminder,now,timeZone);
  const statusFor=(reminder:MedicationReminder)=>{const day=localDay(reminder);return day?medicationReminderStatus(reminder,day):'unavailable';};
  const slot=(!outcomeSeed||outcomeCurrent)&&log.ready&&profileReady&&selected&&(!selected.owner||selected.owner===log.owner)?resolveMedicationTargetAt(log.store,selected,now,timeZone):null;
  const schedules=log.ready&&profileReady&&!selected&&!chatSeed?log.store.reminders:[];
  const active=!profileReady||!log.ready||!!chatSeed?[]:selected?(slot?[slot.reminder]:[]):log.store.reminders.filter(item=>{const day=localDay(item);return !!day&&statusFor(item)==='active'&&medicationOccursOn(item,day);});
  const visibleSchedules=schedules.filter(item=>scheduleFilter==='all'||(scheduleFilter==='current'&&['active','scheduled'].includes(statusFor(item)))||(scheduleFilter==='inactive'&&['paused','ended','replaced'].includes(statusFor(item))));
  // Count scheduled records, not doses taken or adherence. Each reminder
  // retains its own calendar day; this is a display-only projection.
  const todaySlots=active.flatMap(reminder=>{const date=localDay(reminder);return date?reminder.times.map(time=>latestMedicationOutcome(log.store,reminder.id,date,time)):[];});
  const recordedSlots=todaySlots.filter(Boolean).length;
  const review=useMemo(()=>log.ready&&profileReady?reviewMedicationSchedule(log.store,timeZone,now):null,[log.store,log.ready,profileReady,timeZone,now]);
  const chooseSection=(value:MedicationView)=>{setSection(value);setActionNotice('');scroll.current?.scrollTo({y:0,animated:false});};
  const showToday=()=>{setHistoryTarget(undefined);chooseSection('today');onShowToday?.();};
  const visibleRecords=useMemo(()=>selected?[...log.store.records].reverse().filter(record=>record.reminderId===selected.reminderId&&record.scheduledDate===selected.scheduledDate&&record.scheduledTime===selected.scheduledTime):medicationHistoryRecords(log.store.records,historyFilter),[log.store.records,selected?.reminderId,selected?.scheduledDate,selected?.scheduledTime,historyFilter]);

  const changeReminder=async(id:string,enabled:boolean)=>{
    const ok=await log.write(store=>{
      const reminder=store.reminders.find(r=>r.id===id);
      const date=reminder&&medicationDateForReminder(reminder,new Date(),timeZone);
      if(!date)throw Error('Medication schedule unavailable.');
      return setMedicationReminderActive(store,id,enabled,date);
    });
    if(!ok)return;
    setActionNotice(enabled?'Reminder resumed using your saved times.':'Reminder paused. Your records are unchanged.');
    if(enabled)await askAlerts();
  };
  const beginReplacement=(source:MedicationReminder)=>{
    if(!owner||!profileReady||!log.ready||log.saving||source.replacedBy)return;
    setReplacement({source,store:log.store,owner,day:today,zone:timeZone});setReplacementPreview(null);
    // Only the name is copied. Date, dose, unit, instructions, source and
    // timing must be supplied from the user's current written instructions.
    setForm({...blank(''),name:source.name,...(source.days!==undefined?{days:[]}:{})});setFormZone(medicationZone(source,timeZone));
    setShowDetails(false);setValidation('');setActionNotice('');setEditing(true);scroll.current?.scrollTo({y:0,animated:false});
  };
  const update=(change:Partial<MedicationInput>)=>{setValidation('');setReplacementPreview(null);setForm(value=>({...value,...change}));};
  const replacementCurrent=()=>!!replacement&&mounted.current&&scope.current.replacement===replacement&&scope.current.owner===replacement.owner&&
    scope.current.today===replacement.day&&scope.current.timeZone===replacement.zone&&scope.current.store===replacement.store&&scope.current.ready&&scope.current.profileReady&&
    profileDayKey(new Date(),replacement.zone)===replacement.day;
  const previewReplacement=()=>{
    if(!replacement||!replacementCurrent()){setValidation('The saved reminder or calendar changed. Cancel and open a fresh review.');return;}
    try{
      const next=replaceMedicationReminder(replacement.store,replacement.source,form,Crypto.randomUUID(),formZone.trim(),new Date(),replacement.zone);
      setReplacementPreview(next.reminders[next.reminders.length-1]);setValidation('');scroll.current?.scrollTo({y:0,animated:false});
    }catch(e){setValidation(e instanceof Error?e.message:'Check the entered reminder.');}
  };
  const confirmReplacement=async()=>{
    if(!replacement||!replacementPreview||saveLock.current||!replacementCurrent()){setValidation('The saved reminder or calendar changed. Cancel and open a fresh review.');return;}
    const choice=replacementPreview,guard=()=>replacementCurrent()&&scope.current.replacementPreview===choice&&scope.current.form===form&&scope.current.formZone===formZone;
    saveLock.current=true;setReviewSaving(true);
    try{
      if(!guard()||!await log.verifyCurrent(replacement.store)||!guard()){setValidation('The saved reminder changed. Cancel and open a fresh review.');return;}
      // Recheck the real first-day clocks immediately before the exact-byte
      // commit. No existing outcome is copied into the new identity.
      let candidate:MedicationStore;
      try{candidate=replaceMedicationReminder(replacement.store,replacement.source,choice,choice.id,choice.timeZone!,new Date(),replacement.zone);}
      catch(e){setValidation(e instanceof Error?e.message:'Check the entered reminder.');return;}
      const stillValid=()=>{if(!guard())return false;try{replaceMedicationReminder(replacement.store,replacement.source,choice,choice.id,choice.timeZone!,new Date(),replacement.zone);return true;}catch{return false;}};
      const committed=await log.write(store=>{if(store!==replacement.store)throw Error('Saved reminder changed.');return candidate;},stillValid);
      if(!committed){if(mounted.current)setValidation('Could not confirm replacement. Check the saved schedules before retrying.');return;}
      if(!mounted.current)return;
      setReplacement(null);setReplacementPreview(null);setEditing(false);setForm(blank(today));setValidation('');setScheduleFilter('current');setSection('schedules');scroll.current?.scrollTo({y:0,animated:false});
      setActionNotice('Replacement saved. The original reminder is retired; recorded outcomes stay unchanged.'+(Platform.OS==='web'?'':' Device alerts are being reconciled.'));
    }finally{saveLock.current=false;if(mounted.current)setReviewSaving(false);}
  };
  const save=async()=>{
    if(saveLock.current||!log.ready||!profileReady)return;
    const checked=validateMedicationInput(form);
    if('error' in checked){setValidation(checked.error);return;}
    const savedZone=formZone.trim();
    if(!validLifeQuestTimezone(savedZone)){setValidation('Enter a valid timezone, for example Asia/Karachi or UTC.');return;}
    const reminder=createMedicationReminder(checked.value,Crypto.randomUUID(),new Date().toISOString(),savedZone);
    const current=()=>mounted.current&&(!chatSeed||scope.current.owner===chatSeed.owner&&scope.current.today===chatSeed.day&&scope.current.timeZone===chatSeed.zone&&scope.current.store===chatSeed.store&&scope.current.ready&&scope.current.profileReady&&scope.current.form===form&&scope.current.formZone===formZone&&profileDayKey(new Date(),chatSeed.zone)===chatSeed.day);
    saveLock.current=true;setReviewSaving(true);
    try{
      if(chatSeed&&(!current()||!await log.verifyCurrent(chatSeed.store)||!current())){setValidation('Your private reminder records or calendar changed. Return to chat and open a fresh review.');return;}
      let changed=false;
      const ok=await log.write(store=>{if(chatSeed&&store!==chatSeed.store)return store;changed=true;return appendMedicationReminder(store,reminder);},current);
      if(!ok||!changed){if(chatSeed)setValidation('I couldn’t confirm the save. Reopen private reminders and check before trying again.');return;}
      if(!mounted.current)return;
      setEditing(false);setForm(blank(today));setValidation('');setScheduleFilter('all');setSection(statusFor(reminder)==='active'&&medicationOccursOn(reminder,localDay(reminder)??'')?'today':'schedules');setActionNotice('Reminder saved. No intake record was added.');
      await askAlerts();
      if(chatSeed&&mounted.current)onChatSaved?.();
    }finally{saveLock.current=false;if(mounted.current)setReviewSaving(false);}
  };
  const record=async(reminderId:string,scheduledDate:string,scheduledTime:string,outcome:MedicationOutcome)=>{
    const exact={reminderId,scheduledDate,scheduledTime},recordOwner=log.owner;
    const current=()=>log.isOwnerCurrent();
    const reviewGuard=()=>!outcomeSeed||outcomeTargetCurrent(exact);
    if(outcomeSeed){
      if(saveLock.current)return;
      saveLock.current=true;setReviewSaving(true);
      if(outcome==='snoozed'||!reviewGuard()||!await log.verifyCurrent(outcomeSeed.store)||!reviewGuard()){
        saveLock.current=false;if(mounted.current){setReviewSaving(false);setOutcomeRefused(true);}return;
      }
    }
    const saved=await log.write(store=>{if(outcomeSeed&&store!==outcomeSeed.store)throw Error('Private review changed.');
      const resolved=resolveMedicationTargetAt(store,exact,new Date(),timeZone);
      if(!resolved||outcome==='snoozed'&&!resolved.canSnooze)throw new Error('This reminder is unavailable.');
      const previous=latestMedicationOutcome(store,reminderId,scheduledDate,scheduledTime);
      if(previous?.outcome===outcome&&outcome!=='snoozed')return store;
      return recordMedicationOutcome(store,{id:Crypto.randomUUID(),...exact,outcome,
        recordedAt:new Date().toISOString(),correctionOf:previous?.id??null});
    },reviewGuard);
    if(outcomeSeed&&(!saved||!current())){saveLock.current=false;if(mounted.current){setReviewSaving(false);setOutcomeRefused(true);}return;}
    if(!saved||!current())return;
    if(mounted.current)setActionNotice('');
    if(outcome==='snoozed'){
      if(Platform.OS==='web'){setActionNotice('Snooze saved. Device rescheduling is available in the installed app.');return;}
      const status=await scheduleMedicationSnooze(recordOwner,exact,new Date(),10,current);
      if(mounted.current&&current())setActionNotice(status==='ok'?'Reminder snoozed for 10 minutes.':status==='permission'
        ?'Snooze saved, but device notifications are blocked.':'Snooze saved, but the device reminder could not be scheduled.');
    }else {try{await cancelMedicationSnooze(recordOwner,exact,current);}catch{if(mounted.current&&current())setActionNotice('Record saved, but the device alert could not be cleared.');}}
    if(outcomeSeed){saveLock.current=false;if(mounted.current){if(current())onChatSaved?.();else{setReviewSaving(false);setOutcomeRefused(true);}}}
  };
  const alertCopy=Platform.OS==='web'?'Device alerts are available in the installed Android or iOS app.'
    :log.notificationStatus==='permission'?'Device alerts are blocked. Enable LifeQuest notifications in system settings.'
    :log.notificationStatus==='error'?'Device alerts could not be refreshed. Your saved records are unchanged.'
    :log.notificationStatus==='ok'?'Device alerts are scheduled in a rolling 14-day window and refresh when LifeQuest opens.'
    :'Checking device reminders…';
  const alertNeedsAttention=Platform.OS!=='web'&&(log.notificationStatus==='permission'||log.notificationStatus==='error');
  const safetyPanel=(compact=false)=><View style={styles.safety} testID={compact?'medication-schedule-safety':undefined}>
        <Text style={styles.safetyTitle}>Your instructions only</Text>
        <Text style={styles.safetyCopy}>LifeQuest never chooses doses or changes timing. If unsure, choose Not sure; check your saved source or ask your clinician or pharmacist. Never take a second dose based on this log.</Text>
        {(!compact||alertNeedsAttention)&&<View style={styles.alertStatus}><Text accessibilityLiveRegion="polite" style={styles.alertCopy}>{alertCopy}</Text></View>}
        {Platform.OS!=='web'&&log.notificationStatus==='permission'&&<Action label="Allow medication alerts" onPress={()=>void askAlerts()} disabled={log.saving}/>}
      </View>;
  const focused=editing&&!selected;
  const todayView=!outcomeSeed&&!focused&&!selected&&section==='today',schedulesView=!focused&&!selected&&section==='schedules',historyView=!focused&&!selected&&section==='history';
  const cancelEdit=()=>{setReplacement(null);setReplacementPreview(null);setEditing(false);setForm(blank(today));setValidation('');if(chatSeed)onHome();};
  const formBusy=reviewSaving||log.saving;
  const back=()=>{if(formBusy)return;if(focused){setLeave(true);return;}onHome();};
  if(outcomeSeed&&reviewSaving)return <View style={styles.root}><BlueHourHeader title="Review private outcome" back={{label:backLabel,onPress:onHome,disabled:true}}/><View style={styles.leave}><Text accessibilityLiveRegion="polite" style={styles.copy}>Checking the exact private record…</Text></View></View>;
  if(outcomeSeed&&(outcomeRefused||outcomeVerified&&!outcomeScope()))return <View style={styles.root}><BlueHourHeader title="Review private outcome" back={{label:backLabel,onPress:onHome}}/><View style={styles.leave}><Text accessibilityRole="alert" style={styles.error}>The saved reminder or calendar changed. Return to Chat and open a fresh review.</Text><Action label="Return to Chat" onPress={onHome}/></View></View>;
  if(outcomeSeed&&!selected)return <View style={styles.root}><BlueHourHeader title="Review private outcome" back={{label:backLabel,onPress:onHome}}/><ScrollView contentContainerStyle={styles.content}><View style={styles.careIntro} testID="private-outcome-selection"><Text accessibilityRole="header" style={styles.careHeading}>Choose the saved reminder</Text><Text style={styles.careCopy}>Nothing was recorded by your message. Choose only the original scheduled slot.</Text>
   {!outcomeVerified?<Text style={styles.copy}>Checking your private records…</Text>:outcomeMatches.length===0?<Text style={styles.copy}>No exact past or due saved slot matches. Nothing was recorded.</Text>:outcomeMatches.length>1?<Text style={styles.copy}>More than one saved reminder matches. Choose the exact written schedule.</Text>:null}</View>
   {outcomeMatches.map(match=>{const reminder=outcomeSeed.store.reminders.find(row=>row.id===match.reminderId)!;return <View key={match.reminderId} style={styles.card}><Text style={styles.heading}>{nameFor(reminder)}</Text><Text style={styles.copy}>{reminder.dose} {reminder.unit}</Text><Text style={styles.cardMeta}>{match.scheduledDate} · {match.scheduledTime} · {medicationZone(reminder,timeZone)}</Text><Text style={styles.cardMeta}>Source: {reminder.source}</Text><Action primary label={'Review '+nameFor(reminder)+' at '+match.scheduledTime} onPress={()=>{if(outcomeTargetCurrent(match))setHistoryTarget(match);else setOutcomeRefused(true);}}/></View>;})}
   {outcomeSeed.intent.kind==='outcome'&&outcomeSeed.intent.lookup.relative&&<Text style={styles.meta}>For reminders saved in a different timezone, use their original written date instead of today or yesterday.</Text>}
   {safetyPanel(true)}</ScrollView></View>;
  if(!historyScopeValid)return <View style={styles.root}><BlueHourHeader title="Medication & supplements" back={{label:backLabel,onPress:onHome}}/><View style={styles.leave}><Text accessibilityRole="alert" style={styles.error}>The account or profile calendar changed. Return to Chat and open a fresh private history.</Text><Action label="Return to Chat" onPress={onHome}/></View></View>;
  return <View style={styles.root}>
    <BlueHourHeader title={outcomeSeed?'Review private outcome':focused?(replacement?'Replace reminder':'Review reminder'):'Medication & supplements'} back={{label:backLabel,onPress:back,disabled:formBusy||leave}}
      action={focused||!!selected?undefined:{label:'Add reminder',visibleLabel:'Add',onPress:()=>{setReplacement(null);setReplacementPreview(null);setEditing(true);setShowDetails(false);setForm(blank(medicationDateInZone(new Date(),timeZone)??today));setFormZone(timeZone);setValidation('');},disabled:!log.ready||!profileReady||formBusy||!!selected||!!chatSeed||leave}}/>
    {leave?<View style={styles.leave} testID="medication-draft-leave"><Text accessibilityRole="header" style={styles.heading}>Leave this unfinished reminder?</Text><Text style={styles.copy}>Your saved private reminders stay unchanged. Keep editing to retain this draft.</Text><Action label="Keep editing" onPress={()=>setLeave(false)}/><Action label="Discard draft and continue" danger onPress={()=>{setLeave(false);cancelEdit();if(!chatSeed)onHome();}}/></View>:<>
    {!focused&&!selected&&<FocusedSectionTabs sections={medSections} selected={section} label="Medication views" onSelect={chooseSection} disabled={formBusy}/>}
    <ScrollView ref={scroll} contentContainerStyle={[styles.content,focused&&styles.focusedContent]} keyboardShouldPersistTaps="handled">
      {todayView&&<View style={styles.careIntro}>
        <View style={styles.todayIntro}><QuestArtBadge id="medications" tone={semantic.care} inset/><View style={styles.introText}><Text accessibilityRole="header" style={styles.careHeading}>Today’s reminders</Text><Text style={styles.careCopy}>Record your actual outcomes.</Text></View></View>
        {log.ready&&profileReady&&!!todaySlots.length&&<View style={styles.summary} testID="medication-slot-summary">
          <View style={[styles.summaryCell,styles.summarySaved]}><Text style={styles.summarySavedCount}>{recordedSlots}</Text><Text style={styles.summarySavedLabel}>Entries recorded</Text></View>
          <View style={[styles.summaryCell,styles.summaryEmpty]}><Text style={styles.summaryEmptyCount}>{todaySlots.length-recordedSlots}</Text><Text style={styles.summaryEmptyLabel}>No entry yet</Text></View>
          <Text style={styles.summaryNote}>Counts reflect saved entries, not doses taken.</Text>
        </View>}
      </View>}
      {historyView&&<View style={styles.todayIntro}><View style={styles.introText}><Text accessibilityRole="header" style={styles.lightHeading}>Your recorded outcomes</Text><Text style={styles.meta}>Corrections retain the earlier record. A missing entry does not mean you missed a dose.</Text></View></View>}
      {todayView&&safetyPanel()}
      {schedulesView&&safetyPanel(true)}
      {selected&&<View accessibilityLabel={'Opened medication reminder for '+selected.scheduledTime+' on '+selected.scheduledDate}
        style={styles.opened}><Text style={styles.openedTitle}>Opened reminder</Text>
        <Text style={styles.copy}>{selected.scheduledTime} · {selected.scheduledDate}</Text>{!!slot&&<Text style={styles.cardMeta}>Original schedule timezone: {slot.zone}</Text>}<Text style={styles.copy}>{slot?(outcomeSeed?'Choose what you actually did for this slot. If unsure, choose Not sure. Never take a second dose based on this log.':'Record only what you did for this scheduled time. If unsure, choose Not sure.'):log.ready&&profileReady?'This reminder is not available in these records. Nothing can be recorded here.':'Opening the saved reminder…'}</Text>
        {!!slot&&!slot.canSnooze&&<Text style={styles.copy}>This slot is not available for a new snooze.</Text>}
        {(!outcomeSeed||outcomeMatches.length>1)&&<View style={styles.actions}>{!outcomeSeed&&<Action label="Show today’s reminders" onPress={showToday} disabled={log.saving}/>} {!!outcomeSeed&&outcomeMatches.length>1&&<Action label="Choose another saved slot" onPress={()=>setHistoryTarget(undefined)} disabled={log.saving}/>} {!!historyTarget&&!target&&!outcomeSeed&&<Action label="Back to correction history" onPress={()=>{setHistoryTarget(undefined);chooseSection('history');}} disabled={log.saving}/>}</View>}</View>}
      {selected&&!outcomeSeed&&safetyPanel()}
      {!!actionNotice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{actionNotice}</Text>}
      {!!log.error&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.error}>{log.error}</Text>
        {!log.ready&&<Action label="Retry records" onPress={log.retry}/>}</View>}
      {(!log.ready||!profileReady)&&!log.error&&<Text accessibilityLiveRegion="polite" style={styles.meta}>Opening private records…</Text>}
      {(todayView||schedulesView)&&!!review&&(review.clockGaps.length>0||review.omittedCount>0)&&<View style={styles.safety}>
        <Text accessibilityRole="header" style={styles.safetyTitle}>Reminder coverage needs review</Text>
        {!!review.clockGaps.length&&<Text style={styles.safetyCopy}>A saved clock is missing or repeated. LifeQuest cannot guess an alert time. Check your original instructions.</Text>}
        {review.clockGaps.map(gap=><Text key={gap.reminderId+gap.scheduledDate+gap.scheduledTime} style={styles.cardMeta}>{log.store.reminders.find(r=>r.id===gap.reminderId)?.name} · {gap.scheduledDate} {gap.scheduledTime} · {gap.timeZone}</Text>)}
        {!!review.omittedCount&&<Text style={styles.safetyCopy}>{review.omittedCount} upcoming slots are outside the next 50-alert device queue. Open LifeQuest to refresh it.</Text>}
      </View>}
      {focused&&profileReady&&replacement&&<View testID="medication-replacement-original" style={styles.safety}>
        <Text accessibilityRole="header" style={styles.safetyTitle}>Original schedule · stays in history</Text>
        <Text style={styles.copy}>{replacement.source.name} · {replacement.source.dose} {replacement.source.unit}</Text>
        <Text style={styles.cardMeta}>{replacement.source.times.join(', ')} · {medicationZone(replacement.source,replacement.zone)} · {replacement.source.source}</Text>
        {replacement.source.days!==undefined&&<Text style={styles.cardMeta}>Repeat: {medicationRepeatLabel(replacement.source)}</Text>}
        <Text style={styles.safetyCopy}>Confirming retires this reminder immediately, even if the new schedule starts later. Previous recorded outcomes and instructions are preserved. Enter only the instructions you already have; a reminder is not advice to take another dose.</Text>
      </View>}
      {focused&&profileReady&&replacementPreview&&<View testID="medication-replacement-preview" style={styles.careIntro}>
        <Text accessibilityRole="header" style={styles.careHeading}>New reminder · review before saving</Text>
        <Text style={styles.copy}>{replacementPreview.name} · {replacementPreview.dose} {replacementPreview.unit}</Text>
        <Text style={styles.copy}>{replacementPreview.times.join(', ')} · {replacementPreview.timeZone}</Text>
        {replacementPreview.days!==undefined&&<Text style={styles.cardMeta}>Repeat: {medicationRepeatLabel(replacementPreview)} · First date {firstMedicationDate(replacementPreview)}</Text>}
        <Text style={styles.cardMeta}>{replacementPreview.startDate}{replacementPreview.endDate?' to '+replacementPreview.endDate:' · no end date'}</Text>
        <Text style={styles.cardMeta}>Source: {replacementPreview.source}</Text>
        {!!replacementPreview.instructions&&<Text style={styles.copy}>{replacementPreview.instructions}</Text>}
        <Text style={styles.careCopy}>No intake record, reward or planner task will be added. No old reminder is changed until you confirm.</Text>
        <Action label="Edit replacement" onPress={()=>{setReplacementPreview(null);setValidation('');}} disabled={formBusy}/>
      </View>}
      {focused&&profileReady&&!replacementPreview&&<View testID="medication-reminder-editor" style={styles.formGroup}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Schedule</Text>
          <Text style={styles.copy}>{chatSeed?.intent.kind==='clarify'?'The schedule was unclear. Enter the exact written date, times and repeat days. Nothing is saved yet.':chatSeed?'Private review from X. Nothing is saved yet.':replacement?'Enter the new written schedule. Nothing is saved yet.':'Enter the schedule from instructions you already have.'}</Text>
          <Text style={styles.label}>Name</Text>
          <TextInput editable={!formBusy} accessibilityLabel="Medication name" value={form.name} onChangeText={name=>update({name})} style={styles.input}/>
          <Text style={styles.label}>Reminder times</Text>
          <TextInput editable={!formBusy} accessibilityLabel="Medication reminder time" value={form.times.join(', ')} onChangeText={value=>update({times:value.split(',').map(time=>time.trim())})} placeholder={replacement?undefined:chatSeed?.intent.kind==='clarify'?"HH:MM":"09:00, 21:00"} style={styles.input}/>
          {replacement&&<Text style={styles.cardMeta}>Enter the written time in 24-hour HH:MM format. Separate multiple times with a comma.</Text>}
          <View style={styles.row}>
            <View style={styles.field}><Text style={styles.label}>Start date</Text><TextInput editable={!formBusy} accessibilityLabel="Medication start date" value={form.startDate} onChangeText={startDate=>update({startDate})} placeholder="YYYY-MM-DD" style={styles.input}/></View>
            <View style={styles.field}><Text style={styles.label}>End date (optional)</Text><TextInput editable={!formBusy} accessibilityLabel="Medication end date" value={form.endDate??''} onChangeText={value=>update({endDate:value||null})} placeholder="YYYY-MM-DD" style={styles.input}/></View>
          </View>
          <Text style={styles.label}>Repeat</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Medication repeat type" style={styles.repeatModes}>
           {[{label:'Every day',daily:true},{label:'Selected days',daily:false}].map(item=><Pressable key={item.label} accessibilityRole="radio" accessibilityLabel={item.label} accessibilityState={{checked:(form.days===undefined)===item.daily,disabled:formBusy}} aria-checked={(form.days===undefined)===item.daily} disabled={formBusy} onPress={()=>update({days:item.daily?undefined:form.days??[]})} style={[styles.repeatMode,(form.days===undefined)===item.daily&&styles.repeatChosen]}><Text style={(form.days===undefined)===item.daily?styles.repeatChosenText:styles.repeatText}>{item.label}</Text></Pressable>)}
          </View>
          {form.days!==undefined&&<View accessibilityLabel="Written reminder weekdays" testID="medication-weekdays" style={styles.repeatDays}>
           {weekDays.map(item=>{const chosen=form.days!.includes(item.day);return <Pressable key={item.day} accessibilityRole="checkbox" accessibilityLabel={item.full} accessibilityState={{checked:chosen,disabled:formBusy}} aria-checked={chosen} disabled={formBusy} onPress={()=>update({days:chosen?form.days!.filter(day=>day!==item.day):[...form.days!,item.day]})} style={[styles.repeatDay,chosen&&styles.repeatChosen]}><Text style={chosen?styles.repeatChosenText:styles.repeatDayText}>{item.label}</Text></Pressable>;})}
          </View>}
          {form.days!==undefined&&<Text style={styles.cardMeta}>{form.days.length?'Repeat: '+medicationRepeatLabel(form)+(firstMedicationDate(form)?' · First date '+firstMedicationDate(form):''):'Choose the days from your written instructions.'}</Text>}
          <Text style={styles.cardMeta}>Times use {formZone}. {form.endDate===form.startDate?'One date only.':form.days!==undefined?(form.endDate?'Only the selected weekdays through the end date.':'Only the selected weekdays until you pause or set an end date.'):form.endDate?'Repeats daily through the end date.':'Repeats daily until you pause it or set an end date.'}</Text>
        </View>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Instructions</Text>
          <Text style={styles.cardMeta}>Use your existing instructions. X never chooses a dose.</Text>
          <View style={styles.row}>
            <View style={styles.field}><Text style={styles.label}>Dose as written</Text><TextInput editable={!formBusy} accessibilityLabel="Dose as written" value={form.dose} onChangeText={dose=>update({dose})} style={styles.input}/></View>
            <View style={styles.field}><Text style={styles.label}>Unit</Text><TextInput editable={!formBusy} accessibilityLabel="Dose unit" value={form.unit} onChangeText={unit=>update({unit})} style={styles.input}/></View>
          </View>
          <Text style={styles.label}>Source of these instructions</Text>
          <TextInput editable={!formBusy} accessibilityLabel="Medication instruction source" value={form.source} onChangeText={source=>update({source})} placeholder="e.g. prescription label" style={styles.input}/>
          <Pressable accessibilityRole="button" accessibilityLabel="Reminder timezone and optional notes" accessibilityState={{expanded:showDetails}} onPress={()=>setShowDetails(v=>!v)} disabled={formBusy} style={styles.disclosure}><Text style={styles.disclosureLabel}>{showDetails?'−':'+'} Timezone & optional notes</Text></Pressable>
          {showDetails&&<><Text style={styles.label}>Reminder timezone</Text><TextInput editable={!formBusy} accessibilityLabel="Medication reminder timezone" value={formZone} onChangeText={value=>{setValidation('');setReplacementPreview(null);setFormZone(value);}} autoCapitalize="none" maxLength={100} style={styles.input}/><Text style={styles.cardMeta}>The saved timezone stays fixed when you travel.</Text><Text style={styles.label}>Instructions (optional)</Text><TextInput editable={!formBusy} accessibilityLabel="Saved instructions" value={form.instructions} onChangeText={instructions=>update({instructions})} style={[styles.input,styles.multiline]} multiline/></>}
        </View>
        <Text style={styles.meta}>Private on this device. No task, reward or intake record is created by scheduling.</Text>
      </View>}
      {log.ready&&profileReady&&todayView&&!active.length&&<View style={styles.card}><Text style={styles.heading}>{schedules.some(item=>statusFor(item)==='active')?'No reminders scheduled today':'No active reminders'}</Text>
        <Text style={styles.copy}>{schedules.length?'Nothing is scheduled for today in your active reminders.':'Add only instructions you already have. LifeQuest will not infer them.'}</Text>{schedules.length>0&&<Action label="View saved schedules" onPress={()=>chooseSection('schedules')} disabled={log.saving}/>}</View>}
      {(todayView||!!selected)&&active.map(reminder=><View key={reminder.id} style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{nameFor(reminder)}</Text>
        <Text style={styles.copy}>{reminder.dose} {reminder.unit}</Text>
        {!!reminder.instructions&&<Text style={styles.copy}>{reminder.instructions}</Text>}
        <Text style={styles.cardMeta}>Source: {reminder.source}</Text>
        <Text style={styles.cardMeta}>Schedule timezone: {medicationZone(reminder,timeZone)} · {slot?.date??localDay(reminder)}</Text>
        {(slot?[slot.time]:reminder.times).map(time=>{
          const date=slot?.date??localDay(reminder);
          if(!date)return null;
          const targetForSlot=resolveMedicationTargetAt(log.store,{reminderId:reminder.id,scheduledDate:date,scheduledTime:time},now,timeZone);
          const latest=latestMedicationOutcome(log.store,reminder.id,date,time);
          const opened=!!slot;const choices=outcomes.filter(item=>item.value!=='snoozed'||!outcomeSeed&&targetForSlot?.canSnooze);
          const tone=recordTone(latest?.outcome);
          return <View key={time} accessibilityLabel={opened?'Opened medication slot '+time:undefined}
            style={[styles.slot,opened&&styles.openedSlot]}>
            <View testID="medication-slot-status" style={[styles.statusStrip,toneSurface(tone)]}><Text accessibilityLiveRegion="polite" style={[styles.today,{color:tone.ink}]}>{time+' · '+(latest
              ? outcomeLabel(latest.outcome)+(latest.correctionOf?' · corrected':''):'no entry')}</Text></View>
            <View style={styles.actions}>{choices.map(item=><View key={item.value} style={choices.length===4?styles.slotActionHalf:styles.slotActionThird}><Action centered outcome={item.value} recorded={latest?.outcome===item.value}
              label={item.label+': '+nameFor(reminder)+' at '+time} displayLabel={item.label} disabled={log.saving||reviewSaving||!!outcomeSeed&&!outcomeCurrent}
              onPress={()=>void record(reminder.id,date,time,item.value)}/></View>)}</View>
          </View>;
        })}

      </View>)}
      {selected&&outcomeSeed&&safetyPanel(true)}
      {todayView&&!!onOpenCare&&<View style={styles.relatedCare}><Action label="Water & sleep log" displayLabel="Water & sleep log" onPress={onOpenCare} disabled={log.saving}/></View>}
      {schedulesView&&log.ready&&profileReady&&<View style={styles.card} testID="medication-saved-schedules">
        <Text accessibilityRole="header" style={styles.heading}>Saved reminders</Text>
        <Text style={styles.cardMeta}>Pause, resume or replace your schedules. Past entries stay unchanged.</Text>
        <MedicationQueueReview log={log} zone={timeZone} profileReady={profileReady} compact statusCopy={alertNeedsAttention?undefined:alertCopy}/>
        {!schedules.length&&<Text style={styles.copy}>No reminders saved yet.</Text>}
        {!!schedules.length&&<FocusedSectionTabs sections={scheduleFilters} selected={scheduleFilter} label="Filter saved reminders" onSelect={setScheduleFilter} disabled={log.saving}/>}
        {!!schedules.length&&!visibleSchedules.length&&<Text style={styles.copy}>No reminders match this filter.</Text>}
        {visibleSchedules.map(reminder=>{
          const status=statusFor(reminder),tone=scheduleTone(status);
          return <View key={reminder.id} style={styles.slot}>
            <View testID="medication-schedule-status" style={[styles.statusStrip,toneSurface(tone)]}><Text style={[styles.today,{color:tone.ink}]}>{nameFor(reminder)} · {status==='scheduled'?'Scheduled':status==='paused'?'Paused':status==='ended'?'Ended':status==='active'?'Active':status==='replaced'?'Replaced':'Unavailable'}</Text></View>
            <Text style={styles.copy}>{reminder.dose} {reminder.unit} · {reminder.times.join(', ')}</Text>
            <Text style={styles.cardMeta}>{reminder.startDate}{reminder.endDate?' to '+reminder.endDate:' · no end date'} · {reminder.source} · {medicationZone(reminder,timeZone)}</Text>
            {reminder.days!==undefined&&<Text style={styles.cardMeta}>Repeat: {medicationRepeatLabel(reminder)}</Text>}
            {status==='paused'&&<Action label={'Resume reminder: '+nameFor(reminder)} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,true)}/>}
            {(status==='scheduled'||status==='active')&&<Action label={'Pause reminder: '+nameFor(reminder)} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,false)}/>}
            {['scheduled','active','paused'].includes(status)&&<Action label={'Replace reminder: '+nameFor(reminder)} displayLabel="Replace from written instructions" disabled={log.saving||!owner} onPress={()=>beginReplacement(reminder)}/>}
            {status==='replaced'&&<Text style={styles.cardMeta}>Retired on replacement · cannot resume. Existing recorded entries can be reviewed in History.</Text>}
          </View>;
        })}
      </View>}
      {schedulesView&&<Text style={styles.meta}>Each reminder keeps its saved timezone even if your profile changes. Agenda shows only the private reminder minute. Scheduling creates no intake record or rewards.</Text>}
      {(historyView||!!selected)&&log.ready&&profileReady&&<View style={styles.card} testID="medication-history">
        <Text accessibilityRole="header" style={styles.heading}>Correction history</Text>
        {!selected&&<View style={styles.historyFilter} testID="medication-history-filter">
          <Text style={styles.historyFilterTitle}>Original scheduled dates</Text>
          <View style={styles.historyPeriods} accessibilityRole="radiogroup" accessibilityLabel="Recorded date ranges">
            {([{kind:'all'},{kind:'period',days:7,end:today},{kind:'period',days:14,end:today},{kind:'period',days:30,end:today}] as MedicationHistoryFilter[]).map(filter=>{
              const label=filter.kind==='period'?filter.days+' days':'All dates',active=filter.kind==='all'?historyFilter.kind==='all':historyFilter.kind==='period'&&historyFilter.days===(filter as {days:ProgressWindow}).days&&historyFilter.end===today;
              return <Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{checked:active,disabled:formBusy}} aria-checked={active} disabled={formBusy} onPress={()=>chooseHistoryFilter(filter)} style={[styles.historyPeriod,active&&styles.historyPeriodActive]}><Text style={active?styles.historyPeriodActiveText:styles.historyPeriodText}>{filter.kind==='all'?'All':label}</Text></Pressable>;
            })}
          </View>
          <View style={styles.historyRangeLine}><Text style={styles.historyRangeText}>{historyRange?historyRange.start===historyRange.end?historyRange.start:historyRange.start+' – '+historyRange.end:'All saved dates'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Choose original scheduled date" accessibilityState={{expanded:dateEntry,disabled:formBusy}} disabled={formBusy} onPress={()=>{setHistoryDate(historyFilter.kind==='date'?historyFilter.date:today);setDateEntry(v=>!v);setHistoryError('');}} style={styles.historyDateAction}><Text style={styles.historyDateLink}>{dateEntry?'Close date':'Choose date'}</Text></Pressable></View>
          {dateEntry&&<View style={styles.historyDateEntry}><Text style={styles.label}>Original scheduled date</Text><TextInput accessibilityLabel="Original scheduled date" value={historyDate} onChangeText={v=>{setHistoryDate(v);setHistoryError('');}} placeholder="YYYY-MM-DD" maxLength={10} autoCapitalize="none" editable={!formBusy} style={styles.input}/>{!!historyError&&<Text accessibilityRole="alert" style={styles.error}>{historyError}</Text>}<Action label="Show this date" primary disabled={formBusy} onPress={applyHistoryDate}/></View>}
          <Text style={styles.cardMeta}>Periods end on the profile date when selected. Each entry keeps its original schedule date and timezone.</Text>
          <Text accessibilityLiveRegion="polite" style={styles.historyCount}>{visibleRecords.length} recorded {visibleRecords.length===1?'entry':'entries'} · includes corrections</Text>
        </View>}
        {!visibleRecords.length&&<Text style={styles.copy}>No recorded outcomes {selected?'for this exact slot':historyFilter.kind==='all'?'yet':'for these dates'}.</Text>}
        {visibleRecords.slice(0,historyLimit).map(record=>{
          const reminder=log.store.reminders.find(item=>item.id===record.reminderId);
          return <View key={record.id} style={styles.history}>
            <View style={[styles.historyOutcome,toneSurface(recordTone(record.outcome))]}><Text style={[styles.historyOutcomeText,{color:recordTone(record.outcome).ink}]}>{reminder?nameFor(reminder):'Saved item'} · {outcomeLabel(record.outcome)}{record.correctionOf?' · correction':''}</Text></View>
            <Text style={styles.cardMeta}>Scheduled {record.scheduledDate}{record.scheduledTime?' · '+record.scheduledTime:' · legacy entry'}</Text>
            <Text style={styles.cardMeta}>Recorded {new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:reminder?medicationZone(reminder,timeZone):timeZone}).format(new Date(record.recordedAt))}{reminder?' · '+medicationZone(reminder,timeZone):''}</Text>
            {!selected&&profileReady&&record.scheduledTime&&latestMedicationOutcome(log.store,record.reminderId,record.scheduledDate,record.scheduledTime)?.id===record.id&&resolveMedicationTargetAt(log.store,{reminderId:record.reminderId,scheduledDate:record.scheduledDate,scheduledTime:record.scheduledTime},now,timeZone)&&
              <Action label={'Review '+(reminder?nameFor(reminder):'saved item')+' on '+record.scheduledDate+' at '+record.scheduledTime}
               displayLabel="Review entry" disabled={log.saving} onPress={()=>{setActionNotice('');setHistoryTarget({reminderId:record.reminderId,scheduledDate:record.scheduledDate,scheduledTime:record.scheduledTime!});}}/>}
          </View>;
        })}
        {visibleRecords.length>historyLimit&&<Action label="Show older recorded outcomes" disabled={log.saving} onPress={()=>setHistoryLimit(v=>v+20)}/>}
      </View>}
    </ScrollView>
    {focused&&<View style={styles.footer} testID="medication-review-actions">
      {!!validation&&<Text accessibilityLiveRegion="polite" style={styles.footerError}>{validation}</Text>}
      <View style={styles.footerRow}><View style={styles.footerSecondary}><Action label="Cancel reminder" disabled={formBusy} onPress={cancelEdit}/></View><View style={styles.footerPrimary}><Action label={replacement?(replacementPreview?'Confirm replacement':'Review replacement'):'Save reminder'} primary disabled={formBusy||!log.ready||!profileReady} onPress={()=>replacement?(replacementPreview?void confirmReplacement():previewReplacement()):void save()}/></View></View>
    </View>}
    </>}
  </View>;
}
const styles=StyleSheet.create({
  historyFilter:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,padding:9,gap:7},historyFilterTitle:{color:semantic.plan.ink,fontSize:14,fontWeight:'800'},historyPeriods:{flexDirection:'row',flexWrap:'wrap',gap:5},historyPeriod:{flexGrow:1,flexBasis:'22%',minWidth:44,minHeight:44,paddingHorizontal:4,justifyContent:'center',alignItems:'center',backgroundColor:blue.paper,borderColor:semantic.plan.border,borderWidth:1,borderRadius:7},historyPeriodActive:{backgroundColor:semantic.plan.ink,borderColor:semantic.plan.ink},historyPeriodText:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},historyPeriodActiveText:{fontSize:12,fontWeight:'800',color:blue.paper},historyRangeLine:{flexDirection:'row',gap:5,alignItems:'center',justifyContent:'space-between'},historyRangeText:{fontSize:12,fontWeight:'700',color:semantic.plan.ink,flex:1},historyDateAction:{minHeight:44,minWidth:44,justifyContent:'center',paddingHorizontal:4},historyDateLink:{color:semantic.plan.ink,fontSize:12,fontWeight:'800',textDecorationLine:'underline'},historyDateEntry:{gap:6},historyCount:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},historyOutcome:{borderRadius:7,borderWidth:1,padding:6},historyOutcomeText:{fontSize:14,lineHeight:19,fontWeight:'800'},
  repeatModes:{flexDirection:'row',gap:6},repeatMode:{...buttons.tile,flex:1,minWidth:0,minHeight:44,alignItems:'center',justifyContent:'center',padding:6},repeatDays:{flexDirection:'row',flexWrap:'wrap',gap:6},repeatDay:{flexBasis:'22%',flexGrow:1,maxWidth:'24%',minHeight:44,minWidth:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,backgroundColor:blue.paper,alignItems:'center',justifyContent:'center'},repeatChosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},repeatText:{color:blue.cream,fontWeight:'700',fontSize:13},repeatDayText:{color:blue.ink,fontWeight:'700',fontSize:13},repeatChosenText:{color:semantic.care.ink,fontWeight:'800',fontSize:13},
  root:{flex:1,minHeight:0,backgroundColor:blue.night},todayIntro:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},introText:{flex:1,minWidth:0,gap:3},careHeading:{fontSize:18,fontWeight:'800',color:semantic.care.ink},careCopy:{fontSize:12,lineHeight:17,color:semantic.care.ink},careIntro:{gap:8,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10,padding:9},lightHeading:{fontSize:18,fontWeight:'800',color:blue.cream},leave:{margin:12,padding:12,gap:12,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},dangerAction:{backgroundColor:blue.paper,borderColor:blue.ember},dangerText:{...buttons.label,color:blue.ember},content:{padding:12,gap:10},focusedContent:{paddingBottom:16},formGroup:{gap:10},footer:{padding:12,gap:8,borderTopWidth:1,borderTopColor:blue.paperBorder,backgroundColor:blue.night},footerRow:{flexDirection:'row',gap:8},footerPrimary:{flex:1.3},footerSecondary:{flex:1},footerError:{fontSize:13,lineHeight:18,color:'#ffe1c1'},disclosure:{minHeight:44,justifyContent:'center',borderTopWidth:1,borderTopColor:blue.paperBorder},disclosureLabel:{color:blue.ink,fontWeight:'700',fontSize:13},
  summary:{flexDirection:'row',flexWrap:'wrap',gap:7},summaryCell:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',borderRadius:6,padding:6,gap:5,borderWidth:1},summarySaved:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},summaryEmpty:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},summarySavedCount:{fontSize:17,fontWeight:'900',color:semantic.plan.ink},summaryEmptyCount:{fontSize:17,fontWeight:'900',color:semantic.muted.ink},summarySavedLabel:{flex:1,fontSize:11,fontWeight:'700',color:semantic.plan.ink},summaryEmptyLabel:{flex:1,fontSize:11,fontWeight:'700',color:semantic.muted.ink},summaryNote:{width:'100%',fontSize:11,lineHeight:15,color:semantic.care.ink},relatedCare:{alignSelf:'stretch'},statusStrip:{borderWidth:1,borderRadius:6,paddingHorizontal:8,paddingVertical:6},alertStatus:{backgroundColor:semantic.plan.surface,borderRadius:6,padding:7,borderWidth:1,borderColor:semantic.plan.border},alertCopy:{fontSize:12,lineHeight:17,color:semantic.plan.ink},
  safety:{backgroundColor:'#f9e4c2',borderRadius:10,padding:9,gap:4,borderWidth:1,borderColor:'#b98766'},
  safetyTitle:{fontSize:14,fontWeight:'800',color:blue.ink},safetyCopy:{fontSize:12,lineHeight:17,color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
  meta:{fontSize:12,lineHeight:17,color:'#d8cce5'},card:{backgroundColor:blue.paper,borderRadius:10,padding:12,gap:7,borderWidth:1,borderColor:blue.paperBorder},
  heading:{fontSize:18,fontWeight:'800',color:blue.ink},cardMeta:{fontSize:12,lineHeight:17,color:blue.secondary},label:{fontSize:12,fontWeight:'700',color:blue.secondary},
  input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,paddingHorizontal:9,color:blue.ink,backgroundColor:'#fffaf0'},
  multiline:{minHeight:72,paddingTop:8},row:{flexDirection:'row',gap:7},field:{flex:1,minWidth:0,gap:4},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:6},slotActionHalf:{flexBasis:'47%',flexGrow:1,minWidth:0},slotActionThird:{flex:1,minWidth:0},centeredAction:{alignItems:'center'},action:{...buttons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:8},
  primary:{...buttons.selected},outcomeAction:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder},outcomeText:{color:blue.ink,fontSize:12,fontWeight:'700'},recordedText:{fontSize:12,fontWeight:'800'},actionText:{...buttons.label,fontSize:12},disabled:{opacity:.5},error:{color:'#8e2f36',fontSize:13},notice:{color:'#f5dfb8',fontSize:13,fontWeight:'700'},
  opened:{backgroundColor:'#f4d79e',borderColor:blue.gold,borderWidth:2,borderRadius:9,padding:10,gap:2},
  openedTitle:{fontSize:14,fontWeight:'900',color:blue.ember},openedSlot:{borderWidth:2,borderColor:blue.gold,borderRadius:8,padding:7},
  today:{fontSize:14,fontWeight:'800',color:blue.ember},slot:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:7,gap:6},history:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:6,gap:2},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
