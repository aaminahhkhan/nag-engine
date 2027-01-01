import {useEffect,useRef,useState} from 'react';
import {BackHandler,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type ChatProjectTaskLinkSeed,type ProjectCard,type ProjectTaskLink} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import ProjectAgendaLinks,{type ProjectAgendaLinkReview} from './ProjectAgendaLinks';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={seed:ChatProjectTaskLinkSeed;card:ProjectCard|null;ready:boolean;saving:boolean;verify:()=>Promise<boolean>;onChange:(review:ProjectAgendaLinkReview,guard:()=>boolean)=>Promise<{ok:boolean;error?:string}>;onClose:()=>void;onOpenCard:()=>void};
export default function ChatProjectAgendaLinkReview({seed,card,ready,saving,verify,onChange,onClose,onOpenCard}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [verified,setVerified]=useState(false),[checking,setChecking]=useState(!!card&&ready),[receipt,setReceipt]=useState<ProjectTaskLink|null>(null);
 const live=useRef({seed,card,ready,saving,verify,onClose});live.current={seed,card,ready,saving,verify,onClose};
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  let current=true;
  setVerified(false);setChecking(false);
  if(receipt||!card||!ready)return;
  setChecking(true);
  void live.current.verify().then(ok=>{if(current&&live.current.seed===seed&&live.current.card===card&&live.current.ready)setVerified(ok);}).catch(()=>{}).finally(()=>{if(current)setChecking(false);});
  return()=>{current=false;};
 },[seed,card,ready,receipt]);
 const close=()=>{if(!live.current.saving){Keyboard.dismiss();live.current.onClose();}};
 useEffect(()=>{
  if(Platform.OS==='web'){
   const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close();}};
   document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true);
  }
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>sub.remove();
 },[]);
 const save=async(review:ProjectAgendaLinkReview,guard:()=>boolean)=>{
  const result=await onChange(review,guard);
  if(result.ok&&mounted.current&&live.current.seed===seed)setReceipt(review.link);
  return result;
 };
 return <View style={s.root} testID="chat-project-agenda-link-review">
  <BlueHourHeader title="Link Agenda task" focusBack back={{label:'Chat',visibleLabel:'← Chat',onPress:close,disabled:saving}}/>
  <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={s.hero}>
    <Text style={s.kicker}>PRIVATE CARD REFERENCE</Text>
    <Text accessibilityRole="header" style={s.title}>{seed.original.title}</Text>
    <Text style={s.copy}>{seed.original.kind==='exam'?'Exam':'Project'} · {seed.original.dueDate?'Deadline '+formatProjectDate(seed.original.dueDate):'No deadline'}</Text>
    <Text style={s.copy}>Link one existing Agenda task, not a new task or a completion.</Text>
   </View>
   {receipt?<View style={s.receipt} testID="chat-agenda-link-receipt">
     <Text accessibilityRole="header" style={s.doneTitle}>Agenda task linked on this device.</Text>
     <Text style={s.doneTitle}>{receipt.titleAtLink}</Text>
     <Text style={s.doneCopy}>{formatProjectDate(receipt.dayAtLink)} · {seed.original.title}</Text>
     <Text style={s.doneCopy}>Your Agenda task and progress are unchanged.</Text>
     <Pressable accessibilityRole="button" onPress={onOpenCard} style={[buttons.primary,s.action]}><Text style={buttons.label}>Open saved card</Text></Pressable>
     <Pressable accessibilityRole="button" onPress={close} style={[buttons.tile,s.action]}><Text style={buttons.label}>Back to Chat</Text></Pressable>
   </View>:checking?<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking the exact saved card…</Text></View>:!card||!verified||!ready?<View style={s.paper}>
     <Text accessibilityRole="alert" style={s.warning}>The saved card or profile calendar could not be verified. Return to Chat or reload Cards and ask again. Nothing was linked.</Text>
     <Pressable accessibilityRole="button" disabled={saving} onPress={close} style={[buttons.tile,s.action]}><Text style={buttons.label}>Cancel link review</Text></Pressable>
   </View>:<ProjectAgendaLinks card={card} scope={{owner:seed.owner,today:seed.day,zone:seed.zone}} ready={ready&&verified} saving={saving}
     initialSearch={{name:seed.taskName,day:seed.taskDate}} onClose={close} onChange={save}/>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1},content:{padding:12,gap:12,paddingBottom:18},
 hero:{padding:12,gap:5,borderRadius:10,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},kicker:{fontSize:10,fontWeight:'800',letterSpacing:.7,color:semantic.plan.ink},title:{fontSize:20,lineHeight:25,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 paper:{padding:12,gap:10,borderRadius:10,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder},warning:{color:semantic.pending.ink,fontSize:14,lineHeight:21,fontWeight:'700'},
 receipt:{padding:12,gap:10,borderRadius:10,backgroundColor:semantic.done.surface,borderWidth:1,borderColor:semantic.done.border},doneTitle:{color:semantic.done.ink,fontSize:17,lineHeight:22,fontWeight:'800'},doneCopy:{color:semantic.done.ink,fontSize:13,lineHeight:19},
 action:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8}
});
