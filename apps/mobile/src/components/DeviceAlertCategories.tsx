import TomorrowPrayerReview from './TomorrowPrayerReview';
import type {useTomorrowPrayerReview} from '../lib/useTomorrowPrayerReview';
import {useState} from 'react';
import {Platform,Pressable,StyleSheet,Switch,Text,View} from 'react-native';
import {deviceAlertCategories,type DeviceAlertCategory} from '@foundation/core';
import type {useDeviceAlertPreferences} from '../lib/useDeviceAlertPreferences';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const info:Record<DeviceAlertCategory,{title:string;detail:string}>={
 task:{title:'Task phone alerts',detail:'Scheduled starts and check-ins.'},
 study:{title:'Study phone alerts',detail:'Your chosen study-session alarms.'},
 prayer:{title:'Prayer start phone alerts',detail:'Verified starts today, and optionally a reviewed tomorrow. No automatic marking.'},
 care:{title:'Meal & water phone alerts',detail:'Your explicitly requested care-window alarms.'},
};
export default function DeviceAlertCategories({settings,savedGlobal,busy,prayerPhoneStatus,tomorrowPrayer}:{prayerPhoneStatus?:string;tomorrowPrayer?:ReturnType<typeof useTomorrowPrayerReview>;settings:ReturnType<typeof useDeviceAlertPreferences>;savedGlobal:boolean|null;busy:boolean}){
 const styles=usePaletteStyles(base),[reset,setReset]=useState(false);
 const preferences=settings.preferences;
 const count=preferences?deviceAlertCategories.filter(k=>preferences[k]).length:null;
 return <View style={styles.panel} testID="device-alert-categories">
   <Text accessibilityLiveRegion="polite" style={styles.heading}>{count===null?(settings.error?'Selections not verified':'Checking device selections…'):count+' of 4 selected on this device'}</Text>
   <Text style={styles.copy}>Change the alerts you want on this device. Each switch saves immediately, without changing your tasks or X’s tone.</Text>
   <Text testID="device-alert-global" style={styles.notice}>{savedGlobal===null?'Account reminder setting not verified. Device choices stay local.':savedGlobal?'Saved X reminders: On':'Saved X reminders: Off. These choices apply only when you turn them on.'}</Text>
   {preferences&&deviceAlertCategories.map(k=><View key={k} style={styles.rowContainer}>
    <View style={styles.row}><View style={styles.grow}><Text style={styles.label}>{info[k].title}</Text><Text style={styles.copy}>{info[k].detail}</Text><Text style={[styles.state,!preferences[k]&&styles.paused]}>{preferences[k]?'Selected':'Paused on this device'}</Text></View>
    <Switch accessibilityLabel={info[k].title} value={preferences[k]} accessibilityState={{checked:preferences[k],disabled:busy||settings.saving}} aria-checked={preferences[k]} disabled={busy||settings.saving} onValueChange={()=>void settings.save(k)}
      thumbColor={preferences[k]?blue.gold:blue.cream} trackColor={{false:blue.paperBorder,true:blue.violet}} style={styles.switch}/></View>
    {k==='prayer'&&!!prayerPhoneStatus&&<Text testID="prayer-phone-alert-status" accessibilityLiveRegion="polite" style={styles.prayerStatus}>{prayerPhoneStatus}</Text>}
    {k==='prayer'&&tomorrowPrayer&&(preferences.prayer||tomorrowPrayer.hasStored)&&<TomorrowPrayerReview review={tomorrowPrayer} busy={busy||settings.saving}/>}
   </View>)}
   {!!settings.error&&<><Text accessibilityRole="alert" style={styles.warning}>{settings.error}</Text>{!preferences&&<Text style={styles.copy}>LifeQuest will not plan new task, study, prayer or meal/water alerts until these choices are verified. Medication reminders are unaffected.</Text>}<Pressable accessibilityRole="button" disabled={busy||settings.saving} style={styles.secondary} onPress={settings.reload}><Text style={styles.label}>Check categories again</Text></Pressable></>}
   {preferences&&count!==null&&count<4&&!settings.error&&<Pressable accessibilityRole="button" disabled={busy||settings.saving} style={styles.secondary} onPress={settings.reload}><Text style={styles.label}>{settings.saving?'Checking paused alerts…':'Check paused phone alerts'}</Text></Pressable>}
   {settings.pauseChecked&&preferences&&count!==null&&count<4&&!settings.error&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{Platform.OS==='web'?'Selections checked. Phone queue requires the installed app.':'No queued alerts found for the paused categories. Already displayed alerts are not removed.'}</Text>}
   {settings.canReset&&!reset&&<Pressable accessibilityRole="button" disabled={busy||settings.saving} style={styles.secondary} onPress={()=>setReset(true)}><Text style={styles.label}>Reset to all paused</Text></Pressable>}
   {settings.canReset&&reset&&<><Text style={styles.notice}>Replace the unreadable selections with all four paused? Medication and saved times are unchanged.</Text><Pressable accessibilityRole="button" disabled={busy||settings.saving} style={styles.primary} onPress={()=>{void settings.save(null).then(ok=>{if(ok)setReset(false);});}}><Text style={styles.primaryLabel}>Confirm all paused</Text></Pressable><Pressable accessibilityRole="button" style={styles.secondary} onPress={()=>setReset(false)}><Text style={styles.label}>Keep saved settings</Text></Pressable></>}
   <Text style={styles.copy}>Medication alerts remain separate. Phone permission, quiet hours, and saved times still matter; selections do not confirm delivery.</Text>
 </View>;
}
const base=StyleSheet.create({
 panel:{gap:9},grow:{flex:1,minWidth:0,gap:3},
 heading:{fontWeight:'800',fontSize:14,color:meaning.care.ink},copy:{fontSize:12,lineHeight:18,color:blue.ink},
 rowContainer:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:10,gap:8,minHeight:62},
 row:{flexDirection:'row',alignItems:'center',gap:8},
 prayerStatus:{fontSize:12,lineHeight:18,color:meaning.care.ink,backgroundColor:meaning.care.surface,borderWidth:1,borderColor:meaning.care.border,borderRadius:6,padding:8},
 label:{fontSize:14,fontWeight:'800',color:blue.ink},state:{fontSize:12,fontWeight:'700',color:meaning.care.ink},paused:{color:meaning.pending.ink},
 switch:{minHeight:44,minWidth:44},warning:{backgroundColor:meaning.pending.surface,color:meaning.pending.ink,padding:9,borderRadius:6,fontSize:13,fontWeight:'700'},
 notice:{backgroundColor:meaning.care.surface,color:meaning.care.ink,padding:9,borderRadius:6,fontSize:12,lineHeight:17},
 secondary:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,minHeight:44,alignItems:'center',justifyContent:'center'},
 primaryLabel:{...buttons.label},primary:{...buttons.primary,alignItems:'center',justifyContent:'center',minHeight:44},
});
