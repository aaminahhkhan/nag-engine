import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {uniqueWallTimeDate,type MedicationStore} from '@foundation/core';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { prepareTaskNotificationAccess, setAppForeground, syncAllTaskReminders, syncMedicationReminders, syncStudyReminders, type MedicationNotificationTarget } from '../lib/notifications';
import { notificationBackgroundTaskReady, readNotificationBackgroundTaskDebug } from '../lib/notificationBackgroundTask';
import { blueHourButtons as button } from '../theme/blueHourButtons';
import { theme } from '../theme/theme';

const task = { id: 'android-qa-task', occurrence_id: 'android-qa-occurrence', duration_min: null };
const studyPrefix = 'lq-study:android-qa:';
const fixtureState = { trust: 20, level: 1, nags_enabled: true };

/** Mounted only by the isolated Android QA build. All reminders use fictional data. */
export default function AndroidReminderPreview({ onBack,onOpenRoom,onStartCooldown,onOpenUsage,onOpenStudy,onOpenProtected,onOpenGuest,openedMedication,responseDebug }: { onBack: () => void;onOpenRoom?:()=>void;onStartCooldown?:()=>void;onOpenUsage?:()=>void;onOpenStudy?:()=>void;onOpenProtected?:()=>void;onOpenGuest?:()=>void;openedMedication:MedicationNotificationTarget|null;responseDebug:string }) {
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [taskDebug,setTaskDebug]=useState('checking');
  const lock = useRef(false);

  useEffect(() => {
    setAppForeground(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', state => {
      setAppForeground(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(()=>{
    let active=true;
    const poll=()=>{void readNotificationBackgroundTaskDebug().then(value=>{
      if(active&&value)setTaskDebug(value);
    });};
    void notificationBackgroundTaskReady.then(poll);
    const timer=setInterval(poll,500);
    return()=>{active=false;clearInterval(timer);};
  },[]);

  async function run(moved: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setResult('');
    try {
      await prepareTaskNotificationAccess();
      const now = new Date();
      const title = moved ? 'QA moved reminder' : 'QA original reminder';
      const result = await syncAllTaskReminders([{
        ...task, title, scheduled_at: new Date(now.getTime() + (moved ? 55_000 : 35_000)),
      }], fixtureState, now);

      if (moved && result === 'ok') {
        const time = new Date(now.getTime() + 40_000);
        const study = await syncStudyReminders([{ id: studyPrefix + time.getTime(), at: time }]);
        if (study !== 'ok') throw new Error('Could not schedule the study control');
        const medicationAt=new Date(now.getTime()+70_000);
        medicationAt.setUTCSeconds(0,0);
        if(medicationAt.getTime()-now.getTime()<35_000)medicationAt.setUTCMinutes(medicationAt.getUTCMinutes()+1);
        const date=medicationAt.toISOString().slice(0,10),clock=medicationAt.toISOString().slice(11,16);
        const sample:MedicationStore={version:1,records:[],reminders:[{
          id:'android-qa-medication',name:'Fictional QA item',dose:'test',unit:'unit',instructions:'Fictional QA only.',
          times:[clock],startDate:date,endDate:date,source:'Isolated Android QA fixture',active:true,createdAt:now.toISOString(),
        }]};
        // Isolated QA only: the real health screen opens the same saved item
        // after a tray notification, not a synthetic success message.
        await AsyncStorage.setItem('@lifequest/medications/v1/offline-android-medication-fixture',JSON.stringify(sample));
        const medication=await syncMedicationReminders('offline-android-medication-fixture',sample,'UTC',now);
        if(medication!=='ok')throw new Error('Could not schedule the medication control');
      }
      const queued = (await Notifications.getAllScheduledNotificationsAsync()).filter(request =>
        request.content.data?.taskId === task.id || request.identifier.startsWith(studyPrefix) ||
        request.content.data?.kind === 'medication-reminder');
      setResult(result === 'permission'
        ? `Notifications blocked · ${queued.length} queued`
        : `${moved ? 'Replacement' : 'Original'} scheduled · ${queued.length} queued`);
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Scheduling failed');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function profileZoneReplacement(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setResult('');
    try{
      await prepareTaskNotificationAccess();
      const now=new Date(),newWall=new Date(Math.ceil((now.getTime()+65000)/60000)*60000);
      const day=newWall.toISOString().slice(0,10),clock=newWall.toISOString().slice(11,16);
      // The reviewed calendar operation preserves the wall clock and supplies
      // a different canonical instant. Keep the task ID, title and occurrence
      // the same: a text change must not hide a broken instant reconciliation.
      const oldZone='Etc/GMT+1',newZone='UTC';
      const oldAt=uniqueWallTimeDate(day,clock,oldZone),newAt=uniqueWallTimeDate(day,clock,newZone);
      if(!oldAt||!newAt||oldAt.getTime()-newAt.getTime()!==3600000)throw Error('QA clock conversion failed');
      const zoneTask={id:'android-qa-zone-task',occurrence_id:'android-qa-zone-occurrence',duration_min:null,title:'QA profile timezone task'};
      const id='task_occurrence:android-qa-zone-occurrence_beat1';
      const scheduled=async()=> (await Notifications.getAllScheduledNotificationsAsync()).filter(item=>item.identifier===id);
      if(await syncAllTaskReminders([{...zoneTask,scheduled_at:oldAt}],{...fixtureState,timezone:oldZone},now)!=='ok')throw Error('Old profile alarm could not be scheduled');
      const old=await scheduled();
      if(old.length!==1||old[0].content.data?.lifeQuestAtMs!==oldAt.getTime())throw Error('Old profile alarm instant not verified');
      if(await syncAllTaskReminders([{...zoneTask,scheduled_at:newAt}],{...fixtureState,timezone:newZone},new Date())!=='ok')throw Error('New profile alarm could not be scheduled');
      const current=await scheduled();
      if(current.length!==1||current[0].content.data?.lifeQuestAtMs!==newAt.getTime()||current[0].content.body!==old[0].content.body)throw Error('Profile alarm replacement was not exact');
      setResult('Profile timezone replaced · 1 queued · '+oldAt.toISOString()+' → '+newAt.toISOString());
    }catch(error){setResult(error instanceof Error?error.message:'Timezone QA failed');}
    finally{lock.current=false;setBusy(false);}
  }

  async function delayedMedication(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setResult('');
    try{
      const now=new Date(),yesterday=new Date(now.getTime()-86400000).toISOString().slice(0,10);
      const sample:MedicationStore={version:1,records:[],reminders:[{
        id:'android-qa-delayed',name:'Fictional delayed item',dose:'test',unit:'unit',instructions:'',
        times:['09:00','21:00'],startDate:yesterday,endDate:yesterday,source:'Isolated Android QA fixture',
        active:false,createdAt:now.toISOString(),
      }]};
      await AsyncStorage.setItem('@lifequest/medications/v1/offline-android-medication-fixture',JSON.stringify(sample));
      // Deliver an exact older slot through the real OS notification bridge.
      // This isolated control represents a notification left in the tray.
      await Notifications.scheduleNotificationAsync({
        identifier:'lq-med:android-qa-delayed:'+yesterday+':2100',
        content:{title:'QA delayed medication reminder',body:'Fictional delayed reminder only.',data:{
          kind:'medication-reminder',reminderId:'android-qa-delayed',scheduledDate:yesterday,scheduledTime:'21:00'}},
        trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(now.getTime()+5000),channelId:'medication-reminders'},
      });
      setResult('Delayed control scheduled · '+yesterday);
    }catch(error){setResult(error instanceof Error?error.message:'Scheduling failed');}
    finally{lock.current=false;setBusy(false);}
  }

  return <ScrollView contentContainerStyle={styles.page}>
    <Text accessibilityRole="header" style={styles.heading}>Android reminder QA</Text>
    <Text style={styles.body}>Schedules fictional reminders through the Android notification service.</Text>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(false)} style={styles.action}>
      <Text style={button.label}>Schedule original reminder</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(true)} style={styles.action}>
      <Text style={button.label}>Move reminder and add study control</Text>
    </Pressable>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{result}</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>Background task: {taskDebug}</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>Response: {responseDebug}</Text>
    {!!openedMedication&&<Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.heading}>{`Opened medication reminder · ${openedMedication.scheduledTime} · ${openedMedication.scheduledDate}`}</Text>}
    {!!openedMedication&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void delayedMedication()} style={styles.action}><Text style={button.label}>Schedule delayed medication QA</Text></Pressable>}
    {!!onStartCooldown&&<Pressable accessibilityRole="button" disabled={busy} onPress={onStartCooldown} style={styles.action}>
      <Text style={button.label}>Start X break QA</Text>
    </Pressable>}
    {!!onOpenUsage&&<Pressable accessibilityRole="button" disabled={busy} onPress={onOpenUsage} style={styles.action}>
      <Text style={button.label}>Open selected app QA</Text>
    </Pressable>}
    {!!onOpenRoom&&<Pressable accessibilityRole="button" disabled={busy} onPress={onOpenRoom} style={styles.action}>
      <Text style={button.label}>Open X Room QA</Text>
    </Pressable>}
    {!!onOpenStudy&&<Pressable accessibilityRole="button" disabled={busy} onPress={onOpenStudy} style={styles.action}>
      <Text style={button.label}>Open study cards QA</Text>
    </Pressable>}
    {!!onOpenProtected&&<Pressable accessibilityRole="button" disabled={busy} onPress={onOpenProtected} style={styles.action}><Text style={button.label}>Open protected alerts QA</Text></Pressable>}
    {!!onOpenGuest&&<Pressable accessibilityRole="button" disabled={busy} onPress={onOpenGuest} style={styles.action}><Text style={button.label}>Open offline guest QA</Text></Pressable>}
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void profileZoneReplacement()} style={styles.action}>
      <Text style={button.label}>Test profile timezone replacement</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={onBack} style={styles.action}>
      <Text style={button.label}>Back to Agenda QA</Text>
    </Pressable>
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: theme.spacing.md, gap: theme.spacing.sm, backgroundColor: theme.colors.surface },
  heading: { color: theme.colors.textPrimary, fontWeight: '700', fontSize: 20 },
  body: { color: theme.colors.textPrimary },
  action: { ...button.tile, minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
});
