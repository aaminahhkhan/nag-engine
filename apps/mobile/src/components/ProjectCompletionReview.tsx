import {useEffect,useRef} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,projectCompletionBlocker,projectCompletionSummary,type ChatCardCompletionSeed} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ProjectCompletionReview({review,stale,saving,error,onConfirm,onCancel}:{
 review:ChatCardCompletionSeed;stale:boolean;saving:boolean;error:string;onConfirm:()=>void;onCancel:()=>void;
}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const live=useRef({saving,onCancel});live.current={saving,onCancel};
 useEffect(()=>{if(Platform.OS==='web'){
   const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing&&!live.current.saving){event.preventDefault();live.current.onCancel();}};
   document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true);
 }const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{if(!live.current.saving)live.current.onCancel();return true;});return()=>subscription.remove();},[]);
 const card=review.original,complete=review.completionAction==='complete',summary=projectCompletionSummary(card);
 const retained=[summary.chapterCount?summary.chapterCount+' '+(summary.chapterCount===1?'chapter':'chapters'):null,summary.recallCount?summary.recallCount+' recall '+(summary.recallCount===1?'card':'cards'):null,summary.references?summary.references+' reference '+(summary.references===1?'link':'links'):null].filter(Boolean);
 const blocker=projectCompletionBlocker(card,review.completionAction),disabled=stale||saving||!!blocker;
 const action=complete?'Confirm card completion':'Confirm reopen card';
 return <View style={s.root} testID="card-completion-review">
  <BlueHourHeader title="Card status" focusBack back={{label:'Back to card',visibleLabel:'← Card',onPress:onCancel,disabled:saving}}/>
  <ScrollView style={s.scroll} contentContainerStyle={s.content}>
   <View style={s.hero}><QuestArtBadge id={complete?'achievements':'cards'} tone={complete?semantic.done:semantic.plan}/><View style={s.grow}><Text style={s.kicker}>{complete?'REVIEW COMPLETION':'REVIEW REOPENING'}</Text><Text accessibilityRole="header" style={s.title}>{complete?'Complete this card?':'Reopen this card?'}</Text><Text style={s.copy}>{card.kind==='exam'?'Exam':'Project'} · {card.title}</Text><Text style={s.copy}>{card.dueDate?'Deadline '+formatProjectDate(card.dueDate):'No deadline'}</Text></View></View>
   <View style={s.paper}>
    <Text style={s.heading}>{complete?'From active to complete':'From complete to active'}</Text>
    <Text style={s.copy}>{complete?'This card will leave active planning. It stays in your completed cards, not the archive.':'This card will return to active planning with its original deadline and saved next step.'}</Text>
    <View style={s.metrics}><View style={s.metric}><Text style={s.number}>{summary.notes}</Text><Text style={s.small}>Progress records</Text></View><View style={s.metric}><Text style={s.number}>{card.kind==='exam'?summary.studyChecked:summary.learningChecked}</Text><Text style={s.small}>{card.kind==='exam'?'Study checks kept':'Learning checks kept'}</Text></View></View>
    {!!retained.length&&<Text style={s.copy}>{retained.join(' · ')} retained.</Text>}
    {summary.pausedRecall&&<Text style={s.copy}>Your paused recall round stays saved.</Text>}
    {summary.taskLinks>0&&<Text style={s.copy}>{summary.taskLinks} linked Agenda {summary.taskLinks===1?'task stays':'tasks stay'} unchanged.</Text>}
    {!!card.checkInOn&&<Text style={s.copy}>Saved X check-in: {formatProjectDate(card.checkInOn)}. {complete?'It pauses while complete.':'It can resume on its saved date.'}</Text>}
   </View>
   {(summary.studyPending>0||summary.learningPending>0||summary.focus||summary.pendingClocks>0)&&<View style={s.pending}>
    <Text style={s.heading}>{complete?'Remaining work':'Saved work to review'}</Text>
    {summary.studyPending>0&&<Text style={s.copy}>{summary.studyPending} unfinished study {summary.studyPending===1?'session':'sessions'} ({summary.linkedPending} linked to Agenda). {complete?'Unlinked sessions stay saved, not checked.':'Saved dates and links are retained.'}</Text>}
    {summary.learningPending>0&&<Text style={s.copy}>{summary.learningPending} unfinished learning {summary.learningPending===1?'step':'steps'}.</Text>}
    {summary.focus&&<Text style={s.copy}>A focus session is still open.</Text>}
    {summary.pendingClocks>0&&<Text style={s.copy}>{complete?'Pending study times and alerts pause with the card.':'Old pending study times and alerts will be cleared; choose new times yourself.'}</Text>}
   </View>}
   {(stale||blocker||!!error)&&<View style={s.warning}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.warningText}>{stale?'The saved card or profile calendar changed. Cancel and open a fresh review.':blocker??error}</Text>{!!error&&stale&&<Text style={s.copy}>{error}</Text>}</View>}
   <Text style={s.footer}>Your own status choice, not proof of completed work. No Agenda task, study check, XP or Coins changes.</Text>
  </ScrollView>
  <View style={s.dock}>
   <Pressable accessibilityRole="button" accessibilityLabel={action} accessibilityState={{disabled}} disabled={disabled} onPress={onConfirm} style={({pressed})=>[s.primary,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{saving?'Saving…':complete?'Mark complete':'Reopen card'}</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Cancel card status review" disabled={saving} onPress={onCancel} style={({pressed})=>[s.secondary,saving&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>Cancel</Text></Pressable>
  </View>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1},content:{padding:12,gap:10,paddingBottom:18},
 hero:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:10,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 grow:{flex:1,minWidth:0,gap:4},kicker:{color:semantic.plan.ink,fontSize:10,fontWeight:'800',letterSpacing:.7},title:{color:semantic.plan.ink,fontSize:20,lineHeight:25,fontWeight:'800'},
 paper:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:12,gap:9},heading:{fontSize:17,lineHeight:22,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 metrics:{flexDirection:'row',gap:6},metric:{flex:1,minWidth:0,padding:8,gap:2,borderRadius:7,backgroundColor:semantic.done.surface},number:{fontSize:23,lineHeight:27,fontWeight:'800',color:semantic.done.ink},small:{fontSize:12,lineHeight:16,color:semantic.done.ink},
 pending:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:10,padding:12,gap:6},warning:{backgroundColor:blue.paper,borderColor:semantic.pending.border,borderWidth:2,borderRadius:8,padding:10,gap:5},warningText:{fontSize:14,lineHeight:20,fontWeight:'800',color:semantic.pending.ink},
 footer:{fontSize:12,lineHeight:18,color:blue.cream},dock:{padding:10,gap:6,flexDirection:'row',borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},primary:{...art.primary,flex:1,minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:8},secondary:{...art.tile,minHeight:48,minWidth:64,justifyContent:'center',alignItems:'center',paddingHorizontal:8},disabled:{opacity:.5}
});
