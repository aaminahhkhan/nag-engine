import {useEffect,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {deviceAlertCategories,memoryNoteStatus} from '@foundation/core';
import type {usePlannerMemory} from '../lib/usePlannerMemory';
import type {useDeviceAlertPreferences} from '../lib/useDeviceAlertPreferences';
import type {useLocalAISettings} from '../lib/useLocalAISettings';
import type {DeviceChatPrivacyStatus} from './XChatScreen';
import FolderPeerPrivacyControl from './FolderPeerPrivacyControl';
import RememberedFolderPanel,{computerFolderManagementAvailable} from './RememberedFolderPanel';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import type {HomeQuestGlyphId} from './HomeQuestGlyph';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Tone=typeof semantic.plan|typeof semantic.care|typeof semantic.pending|typeof semantic.muted;
type Card={title:string;status:string;description:string;label:string;action:()=>void;glyph:HomeQuestGlyphId;tone:Tone};

export default function PrivacyCheckupScreen({owner,today,calendarReady,memory,localAI,chat,onBack,onMemory,onChat,onAI,alerts,accountReminders,onReminderSettings,onAlertCategories,onUsage}:{owner:string;today:string;calendarReady:boolean;
 memory:ReturnType<typeof usePlannerMemory>;localAI:ReturnType<typeof useLocalAISettings>;chat:DeviceChatPrivacyStatus|null;onBack:()=>void;onMemory:()=>void;onChat:()=>void;onAI:()=>void;alerts:ReturnType<typeof useDeviceAlertPreferences>;accountReminders:boolean|null;onReminderSettings:()=>void;onAlertCategories:()=>void;onUsage:()=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons),[folderManage,setFolderManage]=useState(false);
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onBack();return true;});return()=>sub.remove();},[onBack]);
 const memoryVerified=calendarReady&&memory.ready&&!memory.busy&&!memory.error;
 const noteCount=memoryVerified?memory.entries.filter(entry=>memoryNoteStatus(entry,today)==='chat').length:null;
 const actualChat=chat?.owner===owner?chat:null;
 const chatReady=actualChat&&!actualChat.saving;
 const chatStatus=!chatReady||actualChat.mode==='loading'?'Checking this device…':actualChat.mode==='off'?'Off on this device':actualChat.mode==='on'&&actualChat.messages!==null
 ?'On · '+actualChat.messages+' saved '+(actualChat.messages===1?'message':'messages')+(actualChat.hasDraft?' · Saved draft':''): 'Saved copy needs review';
 const aiStatus=localAI.saving?'Checking this device…':localAI.error?'Setting needs review':!localAI.ready?'Checking this device…':localAI.config?(localAI.preconfigured?'Build-configured · approval needed':'Configured · approval needed'):'Off · Rule-based chat';
 const deviceCount=alerts.ready&&!alerts.saving&&!alerts.error&&alerts.preferences?deviceAlertCategories.filter(k=>alerts.preferences?.[k]).length:null;
 const alertTone=deviceCount===null||accountReminders===null?semantic.pending:semantic.care;
 const cards:Card[]=[
  {title:'Memory notes',status:noteCount===null?'Current notes need review':noteCount+' '+(noteCount===1?'note':'notes')+' can be used in chat',
   description:'Choose which notes X may use. Cloud sync is separate.',label:'Review memory permissions',action:onMemory,glyph:'cards',tone:noteCount===null?semantic.pending:semantic.care},
  {title:'Saved chat',status:chatStatus,description:'Saved messages and draft stay here, not in X’s memory or AI prompts.',label:'Manage saved chat',action:onChat,glyph:'chat',tone:chatReady&&actualChat.mode==='on'?semantic.care:chatReady&&actualChat.mode==='off'?semantic.plan:semantic.pending},
  {title:'Optional local AI',status:aiStatus,description:'X works without AI. A local model is contacted only with your explicit approval.',label:'Review local AI settings',action:onAI,glyph:'help',tone:localAI.error?semantic.pending:semantic.plan}
 ];
 return <View style={styles.page} testID="privacy-checkup">
  <BlueHourHeader title="Privacy checkup" titleStyle={styles.headerTitle} back={{label:'Your data',onPress:onBack}}/>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.hero}><QuestArtBadge id="cards" tone={semantic.care} inset/><View style={styles.heroCopy}><Text accessibilityRole="header" style={styles.heroTitle}>You decide what X knows</Text><Text style={styles.copy}>Review what is saved and what your device can do. Nothing here starts access or sends your data.</Text></View></View>
   {cards.map(card=><View key={card.label} style={[styles.card,{borderColor:card.tone.border}]}><View style={styles.headingRow}><QuestArtBadge id={card.glyph} tone={card.tone} compact inset/><Text accessibilityRole="header" style={styles.heading}>{card.title}</Text></View>
    <Text accessibilityLiveRegion="polite" style={[styles.status,{backgroundColor:card.tone.surface,color:card.tone.ink,borderColor:card.tone.border}]}>{card.status}</Text><Text style={styles.copy}>{card.description}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={card.label} onPress={card.action} style={({pressed})=>[styles.action,pressed&&art.pressed]}><Text style={styles.actionText}>{card.label}</Text><Text accessible={false} style={styles.actionText}>›</Text></Pressable></View>)}
   <View style={[styles.card,{borderColor:alertTone.border}]} testID="privacy-device-alerts">
    <View style={styles.headingRow}><QuestArtBadge id="agenda" tone={semantic.plan} compact inset/><Text accessibilityRole="header" style={styles.heading}>Phone alerts</Text></View>
    <View style={[styles.deviceStatus,{backgroundColor:alertTone.surface,borderColor:alertTone.border}]}>
     <Text accessibilityLiveRegion="polite" style={[styles.deviceLabel,{color:alertTone.ink}]}>{accountReminders===null?'Account reminder setting not verified':'Saved X reminders: '+(accountReminders?'On':'Off')}</Text>
     <Text accessibilityLiveRegion="polite" style={[styles.deviceLabel,{color:alertTone.ink}]}>{deviceCount===null?(alerts.error?'Device selections need review':'Checking device selections…'):deviceCount+' of 4 selected on this device'}</Text>
    </View>
    <Text style={styles.copy}>Account, device and phone permission are separate. Medication alerts have their own controls. This is not a delivery check.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Review phone permission & X reminders" onPress={onReminderSettings} style={({pressed})=>[styles.action,pressed&&art.pressed]}><Text style={styles.actionText}>Review phone permission &amp; X reminders</Text><Text accessible={false} style={styles.actionText}>›</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Review phone alert categories" onPress={onAlertCategories} style={({pressed})=>[styles.action,pressed&&art.pressed]}><Text style={styles.actionText}>Review phone alert categories</Text><Text accessible={false} style={styles.actionText}>›</Text></Pressable>
   </View>
   <View style={[styles.card,{borderColor:semantic.muted.border}]} testID="privacy-app-use">
    <View style={styles.headingRow}><QuestArtBadge id="rest" tone={semantic.muted} compact inset/><Text accessibilityRole="header" style={styles.heading}>App-use access</Text></View>
    <Text style={styles.copy}>Optional Android review of one app you explicitly select. Review or stop your private session from the same control used in Promises. Opening this overview never checks app activity.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Review app-use access" onPress={onUsage} style={({pressed})=>[styles.action,pressed&&art.pressed]}><Text style={styles.actionText}>Review app-use access</Text><Text accessible={false} style={styles.actionText}>›</Text></Pressable>
   </View>
   <View style={styles.card}><View style={styles.headingRow}><QuestArtBadge id="help" tone={semantic.plan} compact inset/><Text accessibilityRole="header" style={styles.heading}>Computer folder access</Text></View><Text style={styles.copy}>Review saved permission or revoke a paired connection. No folder is scanned from this screen.</Text>
    {computerFolderManagementAvailable()&& (folderManage?<RememberedFolderPanel owner={owner} scope={owner+'|privacy-folder'} disabled={false} managementOnly/>:<Pressable accessibilityRole="button" onPress={()=>setFolderManage(true)} style={({pressed})=>[styles.action,pressed&&art.pressed]}><Text style={styles.actionText}>Manage remembered folder</Text></Pressable>)}
    <FolderPeerPrivacyControl key={owner} owner={owner} disabled={false}/>
   </View>
   <Text style={styles.foot}>To export your records or review account deletion, return to Your data.</Text>
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({
 page:{flex:1,minHeight:0,backgroundColor:blue.night},headerTitle:{fontSize:17,lineHeight:22},content:{padding:12,gap:8,paddingBottom:18},
 hero:{flexDirection:'row',alignItems:'flex-start',gap:9,padding:10,borderWidth:1,borderColor:semantic.care.border,borderRadius:12,backgroundColor:semantic.care.surface},heroCopy:{flex:1,minWidth:0,gap:4},heroTitle:{fontSize:18,fontWeight:'800',color:semantic.care.ink},
 card:{backgroundColor:blue.paper,borderWidth:1,borderRadius:10,padding:9,gap:6},headingRow:{flexDirection:'row',alignItems:'center',gap:7},heading:{fontSize:16,fontWeight:'800',color:blue.ink,flex:1,minWidth:0},
 status:{fontSize:14,lineHeight:20,fontWeight:'800',padding:6,borderRadius:6,borderWidth:1},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 action:{...buttons.tile,minHeight:44,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,paddingHorizontal:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},actionText:{fontSize:13,fontWeight:'800',color:semantic.plan.ink,flexShrink:1},
 deviceStatus:{borderWidth:1,borderRadius:6,padding:8,gap:4},deviceLabel:{fontSize:13,lineHeight:19,fontWeight:'800'},
 foot:{color:blue.paper,fontSize:13,lineHeight:19,padding:8}
});
