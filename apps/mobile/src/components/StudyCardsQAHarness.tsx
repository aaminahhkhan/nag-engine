import {useEffect,useState} from 'react';
import {AppState,Platform,Pressable,Text,View} from 'react-native';
import * as Notifications from 'expo-notifications';
import {computeStudyReminderPlan,profileDayKey,studyCompanionCopy,type PlayerCompanionId} from '@foundation/core';
import {useProjectCards} from '../lib/useProjectCards';
import {useStudyReminders} from '../lib/useStudyReminders';
import type {ProfileData} from '../lib/useLifeQuestData';
import {blueHourButtons} from '../theme/blueHourButtons';
import PhoneFrame from './PhoneFrame';
import ProjectCardsScreen from './ProjectCardsScreen';

const owners=['offline-android-study-owner-a','offline-android-study-owner-b'] as const;
const zone='Asia/Karachi';
const currentDay=()=>profileDayKey(new Date(),zone)!;
const qaProfile:ProfileData={display_name:'Fictional study owner',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:true};

/** Mounted only in explicit .invalid QA builds. Uses real account-scoped
 * storage and the real Project Cards UI, not seeded successes or fake results. */
function StudyOwner({owner,index,onSwitch,onBack}:{owner:string;index:number;onSwitch:()=>void;onBack:()=>void}){
 const projects=useProjectCards(owner,zone);
 const [day,setDay]=useState(currentDay);
 const [companion,setCompanion]=useState<PlayerCompanionId|null>(null);
 const [calendarReady,setCalendarReady]=useState(true);
 const [sourceAvailable,setSourceAvailable]=useState(true);
 const [senderEvidence,setSenderEvidence]=useState('');
 const reminderStatus=useStudyReminders(owner,{...projects,ready:projects.ready&&sourceAvailable},Platform.OS==='android'&&calendarReady?qaProfile:null,{companion,ready:true});
 const [alarmEvidence,setAlarmEvidence]=useState('Checking native study alarms…');
 useEffect(()=>{
  if(Platform.OS!=='android'||!projects.ready)return;
  let active=true;setAlarmEvidence('Checking native study alarms…');setSenderEvidence('');
  const check=async()=>{
   const plan=computeStudyReminderPlan(projects.cards,owner,new Date(),{enabled:calendarReady&&sourceAvailable,timeZone:zone,companion});
   const expected=plan.items.map(item=>item.id).sort();
   try{
    const scheduled=(await Notifications.getAllScheduledNotificationsAsync()).filter(item=>item.identifier.startsWith('lq-study:'));
    const actual=scheduled.map(item=>item.identifier).sort();
    const copy=studyCompanionCopy(companion);
    if(active)setSenderEvidence(expected.length>0&&JSON.stringify(actual)===JSON.stringify(expected)&&scheduled.every(item=>item.content.title===copy.title&&item.content.body===copy.body)?'Native study sender: '+copy.title+' verified':'');
    if(active)setAlarmEvidence(JSON.stringify(actual)===JSON.stringify(expected)?
      'Native study alarms: '+actual.length+' verified':'Checking native study alarms…');
   }catch{if(active)setAlarmEvidence('Could not inspect native study alarms.');}
  };
  void check();const timer=setInterval(()=>void check(),500);
  return()=>{active=false;clearInterval(timer);};
 },[owner,projects.cards,projects.ready,day,companion,calendarReady,sourceAvailable]);

 useEffect(()=>{
  const refresh=()=>setDay(currentDay());
  const timer=setInterval(refresh,1000);
  const listener=AppState.addEventListener('change',state=>{if(state==='active')refresh()});
  return()=>{clearInterval(timer);listener.remove()};
 },[]);
 return <View style={{flex:1,minHeight:0}}>
  <Pressable accessibilityRole="button" accessibilityLabel="Switch fictional study owner" disabled={projects.saving}
   onPress={onSwitch} style={{...blueHourButtons.tile,minHeight:44,justifyContent:'center',alignItems:'center'}}>
    <Text style={blueHourButtons.label}>Fictional study owner {index===0?'A':'B'} · switch</Text>
  </Pressable>
  {Platform.OS==='android'&&<><View style={{flexDirection:'row',gap:4}}><Pressable accessibilityRole="button" onPress={()=>{setAlarmEvidence('Checking native study alarms…');setCalendarReady(v=>!v);}} style={{...blueHourButtons.tile,flex:1,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>{calendarReady?'Suspend fictional study calendar':'Restore fictional study calendar'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>{setAlarmEvidence('Checking native study alarms…');setSourceAvailable(v=>!v);}} style={{...blueHourButtons.tile,flex:1,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>{sourceAvailable?'Suspend fictional saved study source':'Restore fictional saved study source'}</Text></Pressable></View><Text accessibilityLiveRegion="polite" style={{paddingVertical:4,paddingHorizontal:8,color:'#EDE2FA',backgroundColor:'#322A4B'}}>{alarmEvidence}</Text>{!!senderEvidence&&<Text style={{color:'#EDE2FA',backgroundColor:'#322A4B'}}>{senderEvidence}</Text>}<Pressable accessibilityRole="button" onPress={()=>{setSenderEvidence('');setCompanion(c=>c?null:'mochi');}} style={{...blueHourButtons.tile,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={blueHourButtons.label}>{companion?'Use default study sender QA':'Use Mochi study sender QA'}</Text></Pressable></>}
  <ProjectCardsScreen projects={{...projects,reminderStatus}} today={day} onHome={onBack} onAgenda={onBack}/>
 </View>;
}
export default function StudyCardsQAHarness({onBack}:{onBack:()=>void}){
 const [index,setIndex]=useState(0);
 return <PhoneFrame><StudyOwner key={owners[index]} index={index} owner={owners[index]} onSwitch={()=>setIndex(v=>1-v)} onBack={onBack}/></PhoneFrame>;
}
