import {useState} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  activeMedicationReminders,createMedicationReminder,latestMedicationOutcome,recordMedicationOutcome,
  validateMedicationInput,type MedicationInput,type MedicationOutcome,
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
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.action,primary&&styles.primary,disabled&&styles.disabled,pressed&&buttons.pressed]}>
    <Text style={styles.actionText}>{displayLabel??label}</Text>
  </Pressable>;
}

export default function MedicationScreen({log,today,timeZone,target,onHome}:{
  log:ReturnType<typeof useMedicationLog>;today:string;timeZone:string;target?:MedicationNotificationTarget;onHome:()=>void;
}){
  const [editing,setEditing]=useState(false);
  const [form,setForm]=useState<MedicationInput>(()=>blank(today));
  const [validation,setValidation]=useState('');
  const [actionNotice,setActionNotice]=useState('');
  const askAlerts=async()=>{
    if(Platform.OS==='web')return;
    try{await requestNotificationPermissions();}catch{}
    log.refreshAlerts();
  };
  const active=activeMedicationReminders(log.store,today).sort((a,b)=>Number(b.id===target?.reminderId)-Number(a.id===target?.reminderId));
  const update=(change:Partial<MedicationInput>)=>{setValidation('');setForm(value=>({...value,...change}));};
  const save=async()=>{
    const checked=validateMedicationInput(form);
    if('error' in checked){setValidation(checked.error);return;}
    const reminder=createMedicationReminder(checked.value,Crypto.randomUUID(),new Date().toISOString());
    if(await log.write(store=>({...store,reminders:[...store.reminders,reminder]}))){
      setEditing(false);setForm(blank(today));setValidation('');
      await askAlerts();
    }
  };
  const record=async(reminderId:string,scheduledTime:string,outcome:MedicationOutcome)=>{
    const previous=latestMedicationOutcome(log.store,reminderId,today,scheduledTime);
    const saved=await log.write(store=>recordMedicationOutcome(store,{id:Crypto.randomUUID(),reminderId,scheduledDate:today,
      scheduledTime,outcome,recordedAt:new Date().toISOString(),correctionOf:previous?.id??null}));
    if(!saved)return;
    setActionNotice('');
    if(outcome==='snoozed'){
      if(Platform.OS==='web'){setActionNotice('Snooze saved. Device rescheduling is available in the installed app.');return;}
      const status=await scheduleMedicationSnooze(reminderId,new Date(),10,{scheduledDate:today,scheduledTime});
      setActionNotice(status==='ok'?'Reminder snoozed for 10 minutes.':status==='permission'
        ?'Snooze saved, but device notifications are blocked.':'Snooze saved, but the device reminder could not be scheduled.');
    }else if(outcome==='taken'||outcome==='skipped')await cancelMedicationSnooze(reminderId);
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
  return <View style={styles.root}>
    <BlueHourHeader title="Medication & supplements" back={{label:'Home',onPress:onHome,disabled:log.saving}}
      action={{label:'Add reminder',onPress:()=>{setEditing(true);setForm(blank(today));setValidation('');},disabled:!log.ready||log.saving}}/>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {!target&&safetyPanel}
      <Text style={styles.meta}>Times below use {timeZone}. Medication actions give no XP, Coins or trust.</Text>
      {target&&<View accessibilityLabel={'Opened medication reminder for '+target.scheduledTime+' on '+target.scheduledDate}
        style={styles.opened}><Text style={styles.openedTitle}>Opened reminder</Text>
        <Text style={styles.copy}>{target.scheduledTime} · {target.scheduledDate}</Text><Text style={styles.copy}>Record only what you did. If unsure, choose Not sure.</Text></View>}
      {!!actionNotice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{actionNotice}</Text>}
      {!!log.error&&<View style={styles.card}><Text accessibilityLiveRegion="polite" style={styles.error}>{log.error}</Text>
        {!log.ready&&<Action label="Retry records" onPress={log.retry}/>}</View>}
      {!log.ready&&!log.error&&<Text accessibilityLiveRegion="polite" style={styles.meta}>Opening private records…</Text>}
      {editing&&<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>New reminder</Text>
        <Text style={styles.label}>Name</Text>
        <TextInput accessibilityLabel="Medication name" value={form.name} onChangeText={name=>update({name})} style={styles.input}/>
        <View style={styles.row}>
          <View style={styles.field}><Text style={styles.label}>Dose as written</Text>
            <TextInput accessibilityLabel="Dose as written" value={form.dose} onChangeText={dose=>update({dose})} style={styles.input}/></View>
          <View style={styles.field}><Text style={styles.label}>Unit</Text>
            <TextInput accessibilityLabel="Dose unit" value={form.unit} onChangeText={unit=>update({unit})} style={styles.input}/></View>
        </View>
        <Text style={styles.label}>Instructions (optional)</Text>
        <TextInput accessibilityLabel="Saved instructions" value={form.instructions} onChangeText={instructions=>update({instructions})}
          style={[styles.input,styles.multiline]} multiline/>
        <Text style={styles.label}>Reminder times in your LifeQuest timezone</Text>
        <TextInput accessibilityLabel="Medication reminder time" value={form.times.join(', ')}
          onChangeText={value=>update({times:value.split(',').map(time=>time.trim())})}
          placeholder="09:00, 21:00" style={styles.input}/>
        <Text style={styles.cardMeta}>Separate multiple times with commas. Each time keeps its own status.</Text>
        <View style={styles.row}>
          <View style={styles.field}><Text style={styles.label}>Start date</Text>
            <TextInput accessibilityLabel="Medication start date" value={form.startDate} onChangeText={startDate=>update({startDate})}
              placeholder="YYYY-MM-DD" style={styles.input}/></View>
          <View style={styles.field}><Text style={styles.label}>End date (optional)</Text>
            <TextInput accessibilityLabel="Medication end date" value={form.endDate??''} onChangeText={value=>update({endDate:value||null})}
              placeholder="YYYY-MM-DD" style={styles.input}/></View>
        </View>
        <Text style={styles.label}>Source of these instructions</Text>
        <TextInput accessibilityLabel="Medication instruction source" value={form.source} onChangeText={source=>update({source})}
          placeholder="e.g. prescription label" style={styles.input}/>
        {!!validation&&<Text accessibilityLiveRegion="polite" style={styles.error}>{validation}</Text>}
        <View style={styles.actions}><Action label="Save reminder" primary disabled={log.saving} onPress={()=>void save()}/>
          <Action label="Cancel reminder" disabled={log.saving} onPress={()=>{setEditing(false);setValidation('');}}/></View>
      </View>}
      {log.ready&&!active.length&&!editing&&<View style={styles.card}><Text style={styles.heading}>No active reminders</Text>
        <Text style={styles.copy}>Add only instructions you already have. LifeQuest will not infer them.</Text></View>}
      {active.map(reminder=><View key={reminder.id} style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{reminder.name}</Text>
        <Text style={styles.copy}>{reminder.dose} {reminder.unit}</Text>
        {!!reminder.instructions&&<Text style={styles.copy}>{reminder.instructions}</Text>}
        <Text style={styles.cardMeta}>Source: {reminder.source}</Text>
        {reminder.times.map(time=>{
          const latest=latestMedicationOutcome(log.store,reminder.id,today,time);
          const opened=target?.reminderId===reminder.id&&target.scheduledDate===today&&target.scheduledTime===time;
          return <View key={time} accessibilityLabel={opened?'Opened medication slot '+time:undefined}
            style={[styles.slot,opened&&styles.openedSlot]}>
            <Text accessibilityLiveRegion="polite" style={styles.today}>{time+' · '+(latest
              ? outcomeLabel(latest.outcome)+(latest.correctionOf?' · corrected':''):'no entry')}</Text>
            <View style={styles.actions}>{outcomes.map(item=><Action key={item.value}
              label={item.label+': '+reminder.name+' at '+time} displayLabel={item.label} disabled={log.saving}
              onPress={()=>void record(reminder.id,time,item.value)}/>)}</View>
          </View>;
        })}
        <Action label={'Pause reminder: '+reminder.name} disabled={log.saving} onPress={()=>void log.write(store=>({
          ...store,reminders:store.reminders.map(item=>item.id===reminder.id?{...item,active:false}:item),
        }))}/>
      </View>)}
      {target&&safetyPanel}
      {!!log.store.records.length&&<View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Correction history</Text>
        {[...log.store.records].reverse().slice(0,20).map(record=>{
          const reminder=log.store.reminders.find(item=>item.id===record.reminderId);
          return <View key={record.id} style={styles.history}>
            <Text style={styles.copy}>{reminder?.name??'Saved item'} · {outcomeLabel(record.outcome)}{record.correctionOf?' · correction':''}</Text>
            <Text style={styles.cardMeta}>{record.scheduledDate}{record.scheduledTime?' · '+record.scheduledTime:' · legacy entry'} · {new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone}).format(new Date(record.recordedAt))}</Text>
          </View>;
        })}
      </View>}
    </ScrollView>
  </View>;
}
const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10},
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
