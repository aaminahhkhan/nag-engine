import {useEffect} from 'react';
import {BackHandler,Platform,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {useDeviceAlertPreferences} from '../lib/useDeviceAlertPreferences';
import type {useLocalAISettings} from '../lib/useLocalAISettings';
import BlueHourHeader from './BlueHourHeader';
import LocalAISettings from './LocalAISettings';
import DeviceAlertCategories from './DeviceAlertCategories';
import PhoneAlertStatus from './PhoneAlertStatus';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type PrivacyDeviceMode='ai'|'categories'|'phone';
/** Device-only controls remain reachable without a verified server profile.
 * Reuse the owner-keyed controllers; never invent or modify the account switch. */
export default function PrivacyDeviceControlScreen({mode,alerts,localAI,accountReminders,onBack}:{mode:PrivacyDeviceMode;alerts:ReturnType<typeof useDeviceAlertPreferences>;localAI:ReturnType<typeof useLocalAISettings>;accountReminders:boolean|null;onBack:()=>void}){
 const styles=usePaletteStyles(base);
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onBack();return true;});return()=>sub.remove();},[onBack]);
 const title=mode==='ai'?'Local AI':mode==='categories'?'Phone categories':'Phone permission';
 return <View style={styles.root} testID="privacy-device-control">
  <BlueHourHeader title={title} back={{label:'Privacy',onPress:onBack}} titleStyle={styles.title}/>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.notice}><Text accessibilityRole="header" style={styles.heading}>Your device controls are available</Text>
    <Text style={styles.copy}>Review this device without a connection to the server. Account reminder settings and saved times are not changed here.</Text></View>
   {mode==='ai'?<LocalAISettings state={localAI}/>:mode==='categories'?<View style={styles.categoryPaper} testID="privacy-device-category-paper"><DeviceAlertCategories settings={alerts} savedGlobal={accountReminders} busy={false}/></View>:<PhoneAlertStatus saved={accountReminders} draft={accountReminders} busy={false}/>}
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},title:{fontSize:17,lineHeight:22},content:{padding:12,gap:12,paddingBottom:22},
 categoryPaper:{backgroundColor:blue.paper,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,padding:10},
 notice:{padding:12,gap:6,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,borderRadius:10},heading:{fontSize:16,lineHeight:21,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:13,lineHeight:19,color:semantic.plan.ink}
});
