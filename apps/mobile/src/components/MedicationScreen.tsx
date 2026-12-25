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
import QuestArtBadge from './QuestArtBadge';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import FocusedSectionTabs from './FocusedSectionTabs';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';

type MedicationView='today'|'schedules'|'history';
const medSections=[{id:'today',label:'Today',accessibleLabel:'Today’s reminders'},{id:'schedules',label:'Schedules',accessibleLabel:'Saved schedules'},{id:'history',label:'History',accessibleLabel:'Correction history'}] as const;
const blank=(today:string):MedicationInput=>({name:'',dose:'',unit:'',instructions:'',times:[''],
  startDate:today,endDate:null,source:''});
const outcomes:{value:MedicationOutcome;label:string}[]=[
  {value:'taken',label:'Taken'},{value:'skipped',label:'Skipped'},
  {value:'snoozed',label:'Snoozed'},{value:'not_sure',label:'Not sure'},
];
const outcomeLabel=(value:MedicationOutcome)=>outcomes.find(item=>item.value===value)?.label??value;

function Action({label,displayLabel,onPress,disabled=false,primary=false,danger=false,centered=false,recorded}:{label:string;displayLabel?:string;onPress:()=>void;disabled?:boolean;primary?:boolean;danger?:boolean;centered?:boolean;recorded?:boolean}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={recorded===undefined?undefined:{selected:recorded}} aria-pressed={recorded} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,primary&&styles.primary,recorded&&styles.recordedAction,danger&&styles.dangerAction,centered&&styles.centeredAction,disabled&&styles.disabled,pressed&&buttons.pressed]}>
    <Text style={danger?styles.dangerText:recorded?styles.recordedText:styles.actionText}>{recorded?'✓ ':''}{displayLabel??label}</Text>
  </Pressable>;
}

export default function MedicationScreen({log,today,timeZone,target,onHome,onShowToday,onOpenCare,backLabel='Home',profileReady=true,owner,chatSeed,onChatSaved}:{
  owner?:string;chatSeed?:ChatPrivateReminderSeed;onChatSaved?:()=>void;
  log:ReturnType<typeof useMedicationLog>;today:string;timeZone:string;target?:MedicationNotificationTarget;onHome:()=>void;backLabel?:string;onShowToday?:()=>void;onOpenCare?:()=>void;profileReady?:boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);

  const [editing,setEditing]=useState(!!chatSeed),[showDetails,setShowDetails]=useState(false);
  const [section,setSection]=useState<MedicationView>('today'),[historyLimit,setHistoryLimit]=useState(20),[leave,setLeave]=useState(false);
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
  const sameNames=useMemo(()=>{const groups=new Map<string,string[]>();for(const r of log.store.reminders){const key=r.name.trim().toLocaleLowerCase();const ids=groups.get(key);if(ids)ids.push(r.id);else groups.set(key,[r.id]);}return groups;},[log.store.reminders]);
  const nameFor=(reminder:MedicationReminder)=>{const ids=sameNames.get(reminder.name.trim().toLocaleLowerCase())??[];return reminder.name+(ids.length>1?' · reminder '+(ids.indexOf(reminder.id)+1):'');};
  const localDay=(reminder:MedicationReminder)=>medicationDateForReminder(reminder,now,timeZone);
  const statusFor=(reminder:MedicationReminder)=>{const day=localDay(reminder);return day?medicationReminderStatus(reminder,day):'unavailable';};
  const slot=log.ready&&profileReady&&selected?resolveMedicationTargetAt(log.store,selected,now,timeZone):null;
  const schedules=log.ready&&profileReady&&!selected&&!chatSeed?log.store.reminders:[];
  const active=!profileReady||!log.ready||!!chatSeed?[]:selected?(slot?[slot.reminder]:[]):log.store.reminders.filter(item=>statusFor(item)==='active');
  const review=useMemo(()=>log.ready&&profileReady?reviewMedicationSchedule(log.store,timeZone,now):null,[log.store,log.ready,profileReady,timeZone,now]);
  const chooseSection=(value:MedicationView)=>{setSection(value);setActionNotice('');scroll.current?.scrollTo({y:0,animated:false});};
  const showToday=()=>{setHistoryTarget(undefined);chooseSection('today');onShowToday?.();};
  const visibleRecords=useMemo(()=>[...log.store.records].reverse().filter(record=>!selected||(record.reminderId===selected.reminderId&&record.scheduledDate===selected.scheduledDate&&record.scheduledTime===selected.scheduledTime)),[log.store.records,selected?.reminderId,selected?.scheduledDate,selected?.scheduledTime]);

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
      const ok=await log.write(store=>{if(chatSeed&&store!==chatSeed.store)return store;changed=true;return {...store,reminders:[...store.reminders,reminder]};},current);
      if(!ok||!changed){if(chatSeed)setValidation('I couldn’t confirm the save. Reopen private reminders and check before trying again.');return;}
      if(!mounted.current)return;
      setEditing(false);setForm(blank(today));setValidation('');setSection(statusFor(reminder)==='active'?'today':'schedules');setActionNotice('Reminder saved. No intake record was added.');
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
        <Text style={styles.safetyCopy}>LifeQuest never chooses doses or changes timing. If unsure, choose Not sure; check your saved source or ask your clinician or pharmacist. Never take a second dose based on this log.</Text>
        <Text accessibilityLiveRegion="polite" style={styles.safetyCopy}>{alertCopy}</Text>
      {Platform.OS!=='web'&&log.notificationStatus==='permission'&&<Action label="Allow medication alerts" onPress={()=>void askAlerts()} disabled={log.saving}/>}
      </View>;
  const focused=editing&&!selected;
  const todayView=!focused&&!selected&&section==='today',schedulesView=!focused&&!selected&&section==='schedules',historyView=!focused&&!selected&&section==='history';
  const cancelEdit=()=>{setEditing(false);setForm(blank(today));setValidation('');if(chatSeed)onHome();};
  const formBusy=reviewSaving||log.saving;
  const back=()=>{if(formBusy)return;if(focused){setLeave(true);return;}onHome();};
  return <View style={styles.root}>
    <BlueHourHeader title={focused?'Review reminder':'Medication & supplements'} back={{label:backLabel,onPress:back,disabled:formBusy||leave}}
      action={focused||!!selected?undefined:{label:'Add reminder',visibleLabel:'Add',onPress:()=>{setEditing(true);setShowDetails(false);setForm(blank(medicationDateInZone(new Date(),timeZone)??today));setFormZone(timeZone);setValidation('');},disabled:!log.ready||!profileReady||formBusy||!!selected||!!chatSeed||leave}}/>
    {leave?<View style={styles.leave} testID="medication-draft-leave"><Text accessibilityRole="header" style={styles.heading}>Leave this unfinished reminder?</Text><Text style={styles.copy}>Your saved private reminders stay unchanged. Keep editing to retain this draft.</Text><Action label="Keep editing" onPress={()=>setLeave(false)}/><Action label="Discard draft and continue" danger onPress={()=>{setLeave(false);cancelEdit();if(!chatSeed)onHome();}}/></View>:<>
    {!focused&&!selected&&<FocusedSectionTabs sections={medSections} selected={section} label="Medication views" onSelect={chooseSection} disabled={formBusy}/>}
    <ScrollView ref={scroll} contentContainerStyle={[styles.content,focused&&styles.focusedContent]} keyboardShouldPersistTaps="handled">
      {todayView&&<View style={[styles.todayIntro,styles.careIntro]}><QuestArtBadge id="medications" tone={semantic.care} inset/><View style={styles.introText}><Text accessibilityRole="header" style={styles.careHeading}>Today’s reminders</Text><Text style={styles.careCopy}>Record your actual outcomes.</Text></View>{!!onOpenCare&&<Action label="Water & sleep log" displayLabel="Water & sleep" onPress={onOpenCare} disabled={log.saving}/>}</View>}
      {schedulesView&&<View style={styles.todayIntro}><View style={styles.introText}><Text accessibilityRole="header" style={styles.lightHeading}>Your saved schedules</Text><Text style={styles.meta}>Pause or resume your entered reminder times. No intake record is created.</Text></View></View>}
      {historyView&&<View style={styles.todayIntro}><View style={styles.introText}><Text accessibilityRole="header" style={styles.lightHeading}>Your recorded outcomes</Text><Text style={styles.meta}>Corrections retain the earlier record. A missing entry does not mean you missed a dose.</Text></View></View>}
      {(todayView||schedulesView)&&safetyPanel}
      {schedulesView&&<Text style={styles.meta}>Each reminder keeps its saved timezone even if your profile changes. Agenda shows only the private reminder minute. Medication actions earn no rewards.</Text>}
      {selected&&<View accessibilityLabel={'Opened medication reminder for '+selected.scheduledTime+' on '+selected.scheduledDate}
        style={styles.opened}><Text style={styles.openedTitle}>Opened reminder</Text>
        <Text style={styles.copy}>{selected.scheduledTime} · {selected.scheduledDate}</Text>{!!slot&&<Text style={styles.cardMeta}>Original schedule timezone: {slot.zone}</Text>}<Text style={styles.copy}>{slot?'Record only what you did for this scheduled time. If unsure, choose Not sure.':log.ready&&profileReady?'This reminder is not available in these records. Nothing can be recorded here.':'Opening the saved reminder…'}</Text>
        {!!slot&&!slot.canSnooze&&<Text style={styles.copy}>This slot is not available for a new snooze.</Text>}
        <View style={styles.actions}><Action label="Show today’s reminders" onPress={showToday} disabled={log.saving}/>{!!historyTarget&&!target&&<Action label="Back to correction history" onPress={()=>{setHistoryTarget(undefined);chooseSection('history');}} disabled={log.saving}/>}</View></View>}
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
      {log.ready&&profileReady&&todayView&&!active.length&&<View style={styles.card}><Text style={styles.heading}>No active reminders</Text>
        <Text style={styles.copy}>Add only instructions you already have. LifeQuest will not infer them.</Text>{schedules.length>0&&<Action label="View saved schedules" onPress={()=>chooseSection('schedules')} disabled={log.saving}/>}</View>}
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
          const opened=!!slot;const choices=outcomes.filter(item=>item.value!=='snoozed'||targetForSlot?.canSnooze);
          return <View key={time} accessibilityLabel={opened?'Opened medication slot '+time:undefined}
            style={[styles.slot,opened&&styles.openedSlot]}>
            <Text accessibilityLiveRegion="polite" style={styles.today}>{time+' · '+(latest
              ? outcomeLabel(latest.outcome)+(latest.correctionOf?' · corrected':''):'no entry')}</Text>
            <View style={styles.actions}>{choices.map(item=><View key={item.value} style={choices.length===4?styles.slotActionHalf:styles.slotActionThird}><Action centered recorded={latest?.outcome===item.value}
              label={item.label+': '+nameFor(reminder)+' at '+time} displayLabel={item.label} disabled={log.saving}
              onPress={()=>void record(reminder.id,date,time,item.value)}/></View>)}</View>
          </View>;
        })}

      </View>)}
      {schedulesView&&log.ready&&profileReady&&<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Saved reminders</Text>
        <Text style={styles.cardMeta}>Active, paused, future and ended schedules. Your past entries stay unchanged.</Text>
        {!schedules.length&&<Text style={styles.copy}>No reminders saved yet.</Text>}
        {schedules.map(reminder=>{
          const status=statusFor(reminder);
          return <View key={reminder.id} style={styles.slot}>
            <Text style={styles.today}>{nameFor(reminder)} · {status==='scheduled'?'Scheduled':status==='paused'?'Paused':status==='ended'?'Ended':status==='active'?'Active':'Unavailable'}</Text>
            <Text style={styles.copy}>{reminder.dose} {reminder.unit} · {reminder.times.join(', ')}</Text>
            <Text style={styles.cardMeta}>{reminder.startDate}{reminder.endDate?' to '+reminder.endDate:' · no end date'} · {reminder.source} · {medicationZone(reminder,timeZone)}</Text>
            {status==='paused'&&<Action label={'Resume reminder: '+nameFor(reminder)} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,true)}/>}
            {(status==='scheduled'||status==='active')&&<Action label={'Pause reminder: '+nameFor(reminder)} disabled={log.saving} onPress={()=>void changeReminder(reminder.id,false)}/>}
          </View>;
        })}
      </View>}
      {selected&&safetyPanel}
      {(historyView||!!selected)&&log.ready&&profileReady&&<View style={styles.card} testID="medication-history">
        <Text accessibilityRole="header" style={styles.heading}>Correction history</Text>
        {!visibleRecords.length&&<Text style={styles.copy}>No recorded outcomes {selected?'for this exact slot':'yet'}.</Text>}
        {visibleRecords.slice(0,historyLimit).map(record=>{
          const reminder=log.store.reminders.find(item=>item.id===record.reminderId);
          return <View key={record.id} style={styles.history}>
            <Text style={styles.copy}>{reminder?nameFor(reminder):'Saved item'} · {outcomeLabel(record.outcome)}{record.correctionOf?' · correction':''}</Text>
            <Text style={styles.cardMeta}>{record.scheduledDate}{record.scheduledTime?' · '+record.scheduledTime:' · legacy entry'} · {new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:reminder?medicationZone(reminder,timeZone):timeZone}).format(new Date(record.recordedAt))}</Text>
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
      <View style={styles.footerRow}><View style={styles.footerSecondary}><Action label="Cancel reminder" disabled={formBusy} onPress={cancelEdit}/></View><View style={styles.footerPrimary}><Action label="Save reminder" primary disabled={formBusy||!log.ready||!profileReady} onPress={()=>void save()}/></View></View>
    </View>}
    </>}
  </View>;
}
const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:blue.night},todayIntro:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},introText:{flex:1,minWidth:0,gap:3},careHeading:{fontSize:18,fontWeight:'800',color:semantic.care.ink},careCopy:{fontSize:12,lineHeight:17,color:semantic.care.ink},careIntro:{flexWrap:'nowrap',backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10,padding:9},lightHeading:{fontSize:18,fontWeight:'800',color:blue.cream},leave:{margin:12,padding:12,gap:12,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},dangerAction:{backgroundColor:blue.paper,borderColor:blue.ember},dangerText:{...buttons.label,color:blue.ember},content:{padding:12,gap:10},focusedContent:{paddingBottom:16},formGroup:{gap:10},footer:{padding:12,gap:8,borderTopWidth:1,borderTopColor:blue.paperBorder,backgroundColor:blue.night},footerRow:{flexDirection:'row',gap:8},footerPrimary:{flex:1.3},footerSecondary:{flex:1},footerError:{fontSize:13,lineHeight:18,color:'#ffe1c1'},disclosure:{minHeight:44,justifyContent:'center',borderTopWidth:1,borderTopColor:blue.paperBorder},disclosureLabel:{color:blue.ink,fontWeight:'700',fontSize:13},
  safety:{backgroundColor:'#f9e4c2',borderRadius:10,padding:9,gap:4,borderWidth:1,borderColor:'#b98766'},
  safetyTitle:{fontSize:14,fontWeight:'800',color:blue.ink},safetyCopy:{fontSize:12,lineHeight:17,color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
  meta:{fontSize:12,lineHeight:17,color:'#d8cce5'},card:{backgroundColor:blue.paper,borderRadius:10,padding:12,gap:7,borderWidth:1,borderColor:blue.paperBorder},
  heading:{fontSize:18,fontWeight:'800',color:blue.ink},cardMeta:{fontSize:12,lineHeight:17,color:blue.secondary},label:{fontSize:12,fontWeight:'700',color:blue.secondary},
  input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,paddingHorizontal:9,color:blue.ink,backgroundColor:'#fffaf0'},
  multiline:{minHeight:72,paddingTop:8},row:{flexDirection:'row',gap:7},field:{flex:1,minWidth:0,gap:4},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:6},slotActionHalf:{flexBasis:'47%',flexGrow:1,minWidth:0},slotActionThird:{flex:1,minWidth:0},centeredAction:{alignItems:'center'},action:{...buttons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:8},
  primary:{...buttons.selected},recordedAction:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},recordedText:{color:semantic.plan.ink,fontSize:12,fontWeight:'800'},actionText:{...buttons.label,fontSize:12},disabled:{opacity:.5},error:{color:'#8e2f36',fontSize:13},notice:{color:'#f5dfb8',fontSize:13,fontWeight:'700'},
  opened:{backgroundColor:'#f4d79e',borderColor:blue.gold,borderWidth:2,borderRadius:9,padding:10,gap:2},
  openedTitle:{fontSize:14,fontWeight:'900',color:blue.ember},openedSlot:{borderWidth:2,borderColor:blue.gold,borderRadius:8,padding:7},
  today:{fontSize:14,fontWeight:'800',color:blue.ember},slot:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:7,gap:6},history:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:6,gap:2},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
