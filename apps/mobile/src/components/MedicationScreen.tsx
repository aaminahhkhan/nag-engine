import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {AppState,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  createMedicationReminder,latestMedicationOutcome,recordMedicationOutcome,resolveMedicationTargetAt,medicationReminderStatus,setMedicationReminderActive,
  medicationDateForReminder,medicationDateInZone,medicationZone,reviewMedicationSchedule,validLifeQuestTimezone,
  validateMedicationInput,profileDayKey,type ChatPrivateReminderSeed,type MedicationInput,type MedicationOutcome,type MedicationReminder,
} from '@foundation/core';
import type {useMedicationLog} from '../lib/useMedicationLog';
import {cancelMedicationSnooze,scheduleMedicationSnooze,requestNotificationPermissions,type MedicationNotificationTarget} from '../lib/notifications';
import BlueHourHeader from './BlueHourHeader';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';

const blank=(today:string):MedicationInput=>({name:'',dose:'',unit:'',instructions:'',times:[''],
  startDate:today,endDate:null,source:''});
const outcomes:{value:MedicationOutcome;label:string}[]=[
  {value:'taken',label:'Taken'},{value:'skipped',label:'Skipped'},
  {value:'snoozed',label:'Snoozed'},{value:'not_sure',label:'Not sure'},
];
const outcomeLabel=(value:MedicationOutcome)=>outcomes.find(item=>item.value===value)?.label??value;

function Action({label,displayLabel,onPress,disabled=false,primary=false}:{label:string;displayLabel?:string;onPress:()=>void;disabled?:boolean;primary?:boolean}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,primary&&styles.primary,disabled&&styles.disabled,pressed&&buttons.pressed]}>
    <Text style={styles.actionText}>{displayLabel??label}</Text>
  </Pressable>;
}

export default function MedicationScreen({log,today,timeZone,target,onHome,onShowToday,onOpenCare,backLabel='Home',profileReady=true,owner,chatSeed,onChatSaved}:{
  owner?:string;chatSeed?:ChatPrivateReminderSeed;onChatSaved?:()=>void;
  log:ReturnType<typeof useMedicationLog>;today:string;timeZone:string;target?:MedicationNotificationTarget;onHome:()=>void;backLabel?:string;onShowToday?:()=>void;onOpenCare?:()=>void;profileReady?:boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);

  const [editing,setEditing]=useState(!!chatSeed),[showDetails,setShowDetails]=useState(false);
  const [form,setForm]=useState<MedicationInput>(()=>({...blank(today),...(chatSeed?.intent.kind==='draft'?chatSeed.intent.prefill:{})}));
  const [formZone,setFormZone]=useState(chatSeed?.zone??timeZone);
  const [reviewSaving,setReviewSaving]=useState(false),saveLock=useRef(false),mounted=useRef(true);
  const scope=useRef({owner,today,timeZone,store:log.store,ready:log.ready,profileReady,form,formZone});scope.current={owner,today,timeZone,store:log.store,ready:log.ready,profileReady,form,formZone};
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
  const selected=target??historyTarget;
  useEffect(()=>{if(selected){scroll.current?.scrollTo({y:0,animated:false});setActionNotice('');}},[selected?.reminderId,selected?.scheduledDate,selected?.scheduledTime]);
  useEffect(()=>{if(target)setHistoryTarget(undefined);},[target]);
  const localDay=(reminder:MedicationReminder)=>medicationDateForReminder(reminder,now,timeZone);
  const statusFor=(reminder:MedicationReminder)=>{const day=localDay(reminder);return day?medicationReminderStatus(reminder,day):'unavailable';};
  const slot=log.ready&&profileReady&&selected?resolveMedicationTargetAt(log.store,selected,now,timeZone):null;
  const other=log.ready&&profileReady&&!selected&&!chatSeed?log.store.reminders.filter(item=>statusFor(item)!=='active'):[];
  const active=!profileReady||!log.ready||!!chatSeed?[]:selected?(slot?[slot.reminder]:[]):log.store.reminders.filter(item=>statusFor(item)==='active');
  const review=useMemo(()=>log.ready&&profileReady?reviewMedicationSchedule(log.store,timeZone,now):null,[log.store,log.ready,profileReady,timeZone,now]);
  const showToday=()=>{setHistoryTarget(undefined);setActionNotice('');onShowToday?.();};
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
  const update=(change:Partial<MedicationInput>)=>{setValidation('');setForm(value=>({...value,...change}));};
  const save=async()=>{
    if(saveLock.current)return;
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
      const ok=await log.write(store=>{if(chatSeed&&store!==chatSeed.store)return store;changed=true;return {...store,reminders:[...store.reminders,reminder]};},current);
      if(!ok||!changed){if(chatSeed)setValidation('I couldn’t confirm the save. Reopen private reminders and check before trying again.');return;}
      if(!mounted.current)return;
      setEditing(false);setForm(blank(today));setValidation('');
      await askAlerts();
      if(chatSeed&&mounted.current)onChatSaved?.();
    }finally{saveLock.current=false;if(mounted.current)setReviewSaving(false);}
  };
  const record=async(reminderId:string,scheduledDate:string,scheduledTime:string,outcome:MedicationOutcome)=>{
    const exact={reminderId,scheduledDate,scheduledTime};
    const saved=await log.write(store=>{
      const resolved=resolveMedicationTargetAt(store,exact,new Date(),timeZone);
      if(!resolved||outcome==='snoozed'&&!resolved.canSnooze)throw new Error('This reminder is unavailable.');
      const previous=latestMedicationOutcome(store,reminderId,scheduledDate,scheduledTime);
      if(previous?.outcome===outcome&&outcome!=='snoozed')return store;
      return recordMedicationOutcome(store,{id:Crypto.randomUUID(),...exact,outcome,
        recordedAt:new Date().toISOString(),correctionOf:previous?.id??null});
    });
    if(!saved)return;
    setActionNotice('');
    if(outcome==='snoozed'){
      if(Platform.OS==='web'){setActionNotice('Snooze saved. Device rescheduling is available in the installed app.');return;}
      const status=await scheduleMedicationSnooze(exact,new Date(),10);
      setActionNotice(status==='ok'?'Reminder snoozed for 10 minutes.':status==='permission'
        ?'Snooze saved, but device notifications are blocked.':'Snooze saved, but the device reminder could not be scheduled.');
    }else {try{await cancelMedicationSnooze(exact);}catch{setActionNotice('Record saved, but the device alert could not be cleared.');}}
  };
  const alertCopy=Platform.OS==='web'?'Device alerts are available in the installed Android or iOS app.'
    :log.notificationStatus==='permission'?'Device alerts are blocked. Enable LifeQuest notifications in system settings.'
    :log.notificationStatus==='error'?'Device alerts could not be refreshed. Your saved records are unchanged.'
    :log.notificationStatus==='ok'?'Device alerts are scheduled in a rolling 14-day window and refresh when LifeQuest opens.'
    :'Checking device reminders…';
  const safetyPanel=<View style={styles.safety}>
        <Text style={styles.safetyTitle}>Your instructions only</Text>
        <Text style={styles.copy}>LifeQuest records exactly what you enter. It does not choose a dose, change timing, or suggest taking a second dose. If you are unsure, check the saved source or ask your clinician or pharmacist.</Text>
        <Text accessibilityLiveRegion="polite" style={styles.copy}>{alertCopy}</Text>
      {Platform.OS!=='web'&&log.notificationStatus==='permission'&&<Action label="Allow medication alerts" onPress={()=>void askAlerts()} disabled={log.saving}/>}
      </View>;
  const focused=editing&&!selected;
  const cancelEdit=()=>{setEditing(false);setValidation('');if(chatSeed)onHome();};
  const formBusy=reviewSaving||log.saving;
  return <View style={styles.root}>
    <BlueHourHeader title={focused?'Review reminder':'Medication & supplements'} back={{label:backLabel,onPress:onHome,disabled:log.saving||reviewSaving}}
      action={focused?undefined:{label:'Add reminder',visibleLabel:'Add',onPress:()=>{setEditing(true);setShowDetails(false);setForm(blank(medicationDateInZone(new Date(),timeZone)??today));setFormZone(timeZone);setValidation('');},disabled:!log.ready||!profileReady||formBusy||!!selected||!!chatSeed}}/>
    <ScrollView ref={scroll} contentContainerStyle={[styles.content,focused&&styles.focusedContent]} keyboardShouldPersistTaps="handled">
      {!selected&&!focused&&!chatSeed&&!!onOpenCare&&<View style={styles.card}><Text style={styles.heading}>Daily care</Text><Text style={styles.copy}>Keep a private record of water and sleep, separate from medication reminders.</Text><Action label="Water & sleep log" onPress={onOpenCare} disabled={log.saving}/></View>}
      {!selected&&!focused&&safetyPanel}
      {!focused&&<Text style={styles.meta}>Every reminder keeps its saved timezone, even if your profile timezone changes. Agenda keeps the saved reminder minute free, showing only a private reminder label. This is not a medication duration or a record of taking it. Medication actions give no XP, Coins or trust.</Text>}
      {selected&&<View accessibilityLabel={'Opened medication reminder for '+selected.scheduledTime+' on '+selected.scheduledDate}
        style={styles.opened}><Text style={styles.openedTitle}>Opened reminder</Text>
        <Text style={styles.copy}>{selected.scheduledTime} · {selected.scheduledDate}</Text>{!!slot&&<Text style={styles.cardMeta}>Original schedule timezone: {slot.zone}</Text>}<Text style={styles.copy}>{slot?'Record only what you did for this scheduled time. If unsure, choose Not sure.':log.ready&&profileReady?'This reminder is not available in these records. Nothing can be recorded here.':'Opening the saved reminder…'}</Text>
        {!!slot&&!slot.canSnooze&&<Text style={styles.copy}>This slot is not available for a new snooze.</Text>}
        <Action label="Show today’s reminders" onPress={showToday} disabled={log.saving}/></View>}
      {!!actionNotice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{actionNotice}</Text>}
      {!!log.error&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.error}>{log.error}</Text>
        {!log.ready&&<Action label="Retry records" onPress={log.retry}/>}</View>}
      {(!log.ready||!profileReady)&&!log.error&&<Text accessibilityLiveRegion="polite" style={styles.meta}>Opening private records…</Text>}
      {!selected&&!focused&&!!review&&(review.clockGaps.length>0||review.omittedCount>0)&&<View style={styles.safety}>
        <Text accessibilityRole="header" style={styles.safetyTitle}>Reminder coverage needs review</Text>
        {!!review.clockGaps.length&&<Text style={styles.copy}>These scheduled clock times are missing or repeated in their saved timezone. LifeQuest cannot safely guess an alert time. Check your original instructions.</Text>}
        {review.clockGaps.map(gap=><Text key={gap.reminderId+gap.scheduledDate+gap.scheduledTime} style={styles.cardMeta}>{log.store.reminders.find(r=>r.id===gap.reminderId)?.name} · {gap.scheduledDate} {gap.scheduledTime} · {gap.timeZone}</Text>)}
        {!!review.omittedCount&&<Text style={styles.copy}>Only the next 50 device alerts fit in the rolling queue; {review.omittedCount} additional upcoming slots are outside it. Return to LifeQuest to refresh the queue.</Text>}
      </View>}
      {focused&&profileReady&&<View testID="medication-reminder-editor" style={styles.formGroup}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Schedule</Text>
          <Text style={styles.copy}>{chatSeed?'Private review from X. Nothing is saved yet.':'Enter the schedule from instructions you already have.'}</Text>
          <Text style={styles.label}>Name</Text>
          <TextInput editable={!formBusy} accessibilityLabel="Medication name" value={form.name} onChangeText={name=>update({name})} style={styles.input}/>
          <Text style={styles.label}>Reminder times</Text>
          <TextInput editable={!formBusy} accessibilityLabel="Medication reminder time" value={form.times.join(', ')} onChangeText={value=>update({times:value.split(',').map(time=>time.trim())})} placeholder="09:00, 21:00" style={styles.input}/>
          <View style={styles.row}>
            <View style={styles.field}><Text style={styles.label}>Start date</Text><TextInput editable={!formBusy} accessibilityLabel="Medication start date" value={form.startDate} onChangeText={startDate=>update({startDate})} placeholder="YYYY-MM-DD" style={styles.input}/></View>
            <View style={styles.field}><Text style={styles.label}>End date (optional)</Text><TextInput editable={!formBusy} accessibilityLabel="Medication end date" value={form.endDate??''} onChangeText={value=>update({endDate:value||null})} placeholder="YYYY-MM-DD" style={styles.input}/></View>
          </View>
          <Text style={styles.cardMeta}>Times use {formZone}. {form.endDate===form.startDate?'One date only.':form.endDate?'Repeats daily through the end date.':'Repeats daily until you pause it or set an end date.'}</Text>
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
          {showDetails&&<><Text style={styles.label}>Reminder timezone</Text><TextInput editable={!formBusy} accessibilityLabel="Medication reminder timezone" value={formZone} onChangeText={value=>{setValidation('');setFormZone(value);}} autoCapitalize="none" maxLength={100} style={styles.input}/><Text style={styles.cardMeta}>The saved timezone stays fixed when you travel.</Text><Text style={styles.label}>Instructions (optional)</Text><TextInput editable={!formBusy} accessibilityLabel="Saved instructions" value={form.instructions} onChangeText={instructions=>update({instructions})} style={[styles.input,styles.multiline]} multiline/></>}
        </View>
        <Text style={styles.meta}>Private on this device. No task, reward or intake record is created by scheduling.</Text>
      </View>}
      {log.ready&&profileReady&&!selected&&!active.length&&!editing&&<View style={styles.card}><Text style={styles.heading}>No active reminders</Text>
        <Text style={styles.copy}>Add only instructions you already have. LifeQuest will not infer them.</Text></View>}
      {!focused&&active.map(reminder=><View key={reminder.id} style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{reminder.name}</Text>
        <Text style={styles.copy}>{reminder.dose} {reminder.unit}</Text>
        {!!reminder.instructions&&<Text style={styles.copy}>{reminder.instructions}</Text>}
        <Text style={styles.cardMeta}>Source: {reminder.source}</Text>
        <Text style={styles.cardMeta}>Schedule timezone: {medicationZone(reminder,timeZone)} · {localDay(reminder)}</Text>
        {(slot?[slot.time]:reminder.times).map(time=>{
          const date=slot?.date??localDay(reminder);
          if(!date)return null;
          const targetForSlot=resolveMedicationTargetAt(log.store,{reminderId:reminder.id,scheduledDate:date,scheduledTime:time},now,timeZone);
          const latest=latestMedicationOutcome(log.store,reminder.id,date,time);
          const opened=!!slot;
          return <View key={time} accessibilityLabel={opened?'Opened medication slot '+time:undefined}
            style={[styles.slot,opened&&styles.openedSlot]}>
            <Text accessibilityLiveRegion="polite" style={styles.today}>{time+' · '+(latest
              ? outcomeLabel(latest.outcome)+(latest.correctionOf?' · corrected':''):'no entry')}</Text>
            <View style={styles.actions}>{outcomes.filter(item=>item.value!=='snoozed'||targetForSlot?.canSnooze).map(item=><Action key={item.value}
              label={item.label+': '+reminder.name+' at '+time} displayLabel={item.label} disabled={log.saving}
              onPress={()=>void record(reminder.id,date,time,item.value)}/>)}</View>
          </View>;
        })}
        {!selected&&<Action label={'Pause reminder: '+reminder.name} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,false)}/>}
      </View>)}
      {!focused&&!!other.length&&<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Other saved reminders</Text>
        <Text style={styles.cardMeta}>Paused and future schedules stay here. Your past entries are kept.</Text>
        {other.map(reminder=>{
          const status=statusFor(reminder);
          return <View key={reminder.id} style={styles.slot}>
            <Text style={styles.today}>{reminder.name} · {status==='scheduled'?'Scheduled':status==='paused'?'Paused':status==='ended'?'Ended':'Unavailable'}</Text>
            <Text style={styles.copy}>{reminder.dose} {reminder.unit} · {reminder.times.join(', ')}</Text>
            <Text style={styles.cardMeta}>{reminder.startDate}{reminder.endDate?' to '+reminder.endDate:' · no end date'} · {reminder.source} · {medicationZone(reminder,timeZone)}</Text>
            {status==='paused'&&<Action label={'Resume reminder: '+reminder.name} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,true)}/>}
            {status==='scheduled'&&<Action label={'Pause reminder: '+reminder.name} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,false)}/>}
          </View>;
        })}
      </View>}
      {selected&&safetyPanel}
      {!focused&&log.ready&&profileReady&&!!log.store.records.length&&<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Correction history</Text>
        {[...log.store.records].reverse().slice(0,20).map(record=>{
          const reminder=log.store.reminders.find(item=>item.id===record.reminderId);
          return <View key={record.id} style={styles.history}>
            <Text style={styles.copy}>{reminder?.name??'Saved item'} · {outcomeLabel(record.outcome)}{record.correctionOf?' · correction':''}</Text>
            <Text style={styles.cardMeta}>{record.scheduledDate}{record.scheduledTime?' · '+record.scheduledTime:' · legacy entry'} · {new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:reminder?medicationZone(reminder,timeZone):timeZone}).format(new Date(record.recordedAt))}</Text>
            {!selected&&profileReady&&record.scheduledTime&&latestMedicationOutcome(log.store,record.reminderId,record.scheduledDate,record.scheduledTime)?.id===record.id&&resolveMedicationTargetAt(log.store,{reminderId:record.reminderId,scheduledDate:record.scheduledDate,scheduledTime:record.scheduledTime},now,timeZone)&&
              <Action label={'Review '+(reminder?.name??'saved item')+' on '+record.scheduledDate+' at '+record.scheduledTime}
               displayLabel="Review entry" disabled={log.saving} onPress={()=>{setActionNotice('');setHistoryTarget({reminderId:record.reminderId,scheduledDate:record.scheduledDate,scheduledTime:record.scheduledTime!});}}/>}
          </View>;
        })}
      </View>}
    </ScrollView>
    {focused&&<View style={styles.footer} testID="medication-review-actions">
      {!!validation&&<Text accessibilityLiveRegion="polite" style={styles.footerError}>{validation}</Text>}
      <View style={styles.footerRow}><View style={styles.footerSecondary}><Action label="Cancel reminder" disabled={formBusy} onPress={cancelEdit}/></View><View style={styles.footerPrimary}><Action label="Save reminder" primary disabled={formBusy||!log.ready} onPress={()=>void save()}/></View></View>
    </View>}
  </View>;
}
const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10},focusedContent:{paddingBottom:16},formGroup:{gap:10},footer:{padding:12,gap:8,borderTopWidth:1,borderTopColor:blue.paperBorder,backgroundColor:blue.night},footerRow:{flexDirection:'row',gap:8},footerPrimary:{flex:1.3},footerSecondary:{flex:1},footerError:{fontSize:13,lineHeight:18,color:'#ffe1c1'},disclosure:{minHeight:44,justifyContent:'center',borderTopWidth:1,borderTopColor:blue.paperBorder},disclosureLabel:{color:blue.ink,fontWeight:'700',fontSize:13},
  safety:{backgroundColor:'#f9e4c2',borderRadius:10,padding:12,gap:5,borderWidth:1,borderColor:'#b98766'},
  safetyTitle:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
  meta:{fontSize:12,lineHeight:17,color:'#d8cce5'},card:{backgroundColor:blue.paper,borderRadius:10,padding:12,gap:7,borderWidth:1,borderColor:blue.paperBorder},
  heading:{fontSize:18,fontWeight:'800',color:blue.ink},cardMeta:{fontSize:12,lineHeight:17,color:blue.secondary},label:{fontSize:12,fontWeight:'700',color:blue.secondary},
  input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,paddingHorizontal:9,color:blue.ink,backgroundColor:'#fffaf0'},
  multiline:{minHeight:72,paddingTop:8},row:{flexDirection:'row',gap:7},field:{flex:1,minWidth:0,gap:4},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:6},action:{...buttons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:8},
  primary:{...buttons.primary},actionText:{...buttons.label,fontSize:12},disabled:{opacity:.5},error:{color:'#8e2f36',fontSize:13},notice:{color:'#f5dfb8',fontSize:13,fontWeight:'700'},
  opened:{backgroundColor:'#f4d79e',borderColor:blue.gold,borderWidth:2,borderRadius:9,padding:10,gap:2},
  openedTitle:{fontSize:14,fontWeight:'900',color:blue.ember},openedSlot:{borderWidth:2,borderColor:blue.gold,borderRadius:8,padding:7},
  today:{fontSize:14,fontWeight:'800',color:blue.ember},slot:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:7,gap:6},history:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:6,gap:2},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
