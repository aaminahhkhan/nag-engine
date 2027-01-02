import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {type ChatTaskBatchRow,type CardBatchRow} from '@foundation/core';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

export type MixedReviewOutcome={kind:'pending'|'discarded'|'unconfirmed'}|{kind:'saved'|'parked';count:number};
export type MixedGroup='tasks'|'cards';
type Props={tasks:ChatTaskBatchRow[];cards:CardBatchRow[];taskResult:MixedReviewOutcome;cardResult:MixedReviewOutcome;active:MixedGroup|null;missing:boolean;stale:boolean;busy:boolean;onOpen:(group:MixedGroup)=>void;onClose:()=>void;onMissing:()=>void};
function status(result:MixedReviewOutcome,count:number,group:MixedGroup){
 const unit=group==='tasks'?'task':'card';
 if(result.kind==='pending')return count+' '+unit+(count===1?'':'s')+' to review';
 if(result.kind==='saved')return result.count+' '+unit+(result.count===1?'':'s')+' saved';
 if(result.kind==='parked')return result.count+' '+unit+(result.count===1?'':'s')+' kept on this device (not on Agenda)';
 if(result.kind==='unconfirmed')return 'Not confirmed · check '+(group==='tasks'?'Agenda':'Cards');
 return 'Discarded';
}
export default function MixedPlanHub({tasks,cards,taskResult,cardResult,active,missing,stale,busy,onOpen,onClose,onMissing}:Props){
 const s=usePaletteStyles(styles),a=usePaletteStyles(art);
 const [confirm,setConfirm]=useState(false);
 const complete=taskResult.kind!=='pending'&&cardResult.kind!=='pending';
 const button=(label:string,click:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={click} style={({pressed})=>[s.control,primary?a.primary:a.tile,disabled&&{opacity:.5},pressed&&a.pressed]}><Text style={a.label}>{label}</Text></Pressable>;
 return <View testID="mixed-plan-hub" style={s.panel}>
  <Text style={s.kicker}>X · YOUR RESPONSIBILITIES</Text><Text accessibilityRole="header" style={s.title}>{complete?'Mixed review finished':'A place for each plan'}</Text>
  <Text style={s.note}>{active?'Finish the open review below, then continue here.':complete?'Only confirmed groups were saved.':'Review either group first. Unsaved drafts stay in this chat session.'}</Text>
  {stale&&<Text accessibilityLiveRegion="polite" style={s.warning}>Your calendar changed. Close the remaining draft and ask again.</Text>}
  <View testID="mixed-task-group" style={s.tasks}>
   <Text style={s.heading}>Agenda tasks</Text><Text style={s.note}>{status(taskResult,tasks.length,'tasks')}</Text>
   {!active&&taskResult.kind==='pending'&&<Text style={s.preview}>{tasks.slice(0,2).map(row=>row.title).join(' · ')}{tasks.length>2?' · +'+(tasks.length-2)+' more':''}</Text>}
   {!active&&taskResult.kind==='pending'&&button('Review Agenda tasks',()=>{setConfirm(false);onOpen('tasks')},true,busy||stale)}
  </View>
  <View testID="mixed-card-group" style={s.cards}>
   <Text style={s.heading}>Exam & project cards</Text><Text style={s.note}>{status(cardResult,cards.length,'cards')}</Text>
   {!active&&cardResult.kind==='pending'&&<Text style={s.preview}>{cards.slice(0,2).map(row=>row.item.title).join(' · ')}{cards.length>2?' · +'+(cards.length-2)+' more':''}</Text>}
   {!active&&cardResult.kind==='pending'&&button('Review exam and project cards',()=>{setConfirm(false);onOpen('cards')},taskResult.kind!=='pending',busy||stale)}
  </View>
  {active&&missing&&button('Close unconfirmed group',onMissing,false,busy)}
  {!active&&(complete?button('Finish mixed review',onClose,true,busy):confirm?<View style={s.actions}><Text style={s.warning}>Discard only remaining unsaved drafts? Confirmed groups stay saved.</Text>{button('Keep reviewing',()=>setConfirm(false),true,busy)}{button('Discard remaining drafts',onClose,false,busy)}</View>:button('Close mixed review',()=>setConfirm(true),false,busy))}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:10,padding:12,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10},
 kicker:{fontSize:11,fontWeight:'800',letterSpacing:1,color:blue.secondary},title:{fontSize:19,fontWeight:'800',color:blue.ink},
 heading:{fontSize:16,fontWeight:'800',color:blue.ink},note:{fontSize:13,lineHeight:19,color:blue.secondary},label:{fontSize:14,fontWeight:'700',color:blue.ink},
 tasks:{gap:7,padding:10,borderRadius:7,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},
 cards:{gap:7,padding:10,borderRadius:7,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1},
 preview:{fontSize:13,lineHeight:19,fontWeight:'600',color:blue.ink},
 control:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:9,paddingVertical:8},
 warning:{fontSize:13,color:blue.ember,lineHeight:19},actions:{gap:6}
});
