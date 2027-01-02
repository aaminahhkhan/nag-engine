import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type PlannerReminderReview as Review,type PlannerReminderTarget} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';

/** Read-only until the person chooses an ordinary Agenda or Study action.
 * The modal does not unmount the screen that was open before the alert. */
export default function PlannerReminderReview({target,review,checking,unavailable,onRetry,onClose,onOpen}:{
 target:PlannerReminderTarget;review:Review|null;checking:boolean;unavailable:boolean;
 onRetry:()=>void;onClose:()=>void;onOpen:()=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const task=review?.kind==='task'?review.task:undefined;
 const study=review?.kind==='study'?review:undefined;
 const settled=task?task.status!=='pending':study?.session.complete===true;
 const appearance=settled?semantic.done:semantic.plan;
 const date=task?.occurrence_date??study?.session.day;
 const clock=task?.schedule_time?.slice(0,5)??study?.session.reminderTime;
 const action=(label:string,press:()=>void,primary=false)=><Pressable accessibilityRole="button" onPress={press} style={({pressed})=>[styles.action,primary?art.primary:styles.secondary,pressed&&art.pressed]}><Text style={primary?art.label:styles.secondaryText}>{label}</Text></Pressable>;
 return <Modal visible animationType="none" transparent onRequestClose={onClose}>
   <View style={styles.overlay}>
    <View style={styles.sheet} testID="planner-reminder-review" accessibilityViewIsModal>
     <BlueHourHeader title="From your reminder" back={{label:'Dismiss reminder review',visibleLabel:'Close',onPress:onClose}}/>
     <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {checking?<View style={styles.message}><Text accessibilityLiveRegion="polite" style={styles.heading}>Checking the saved plan…</Text><Text style={styles.copy}>Nothing has been marked or started.</Text></View>:
       !review?<View style={styles.message}><QuestArtBadge id="agenda" tone={semantic.pending} inset compact/><Text accessibilityRole="header" style={styles.heading}>{unavailable?'Saved plan unavailable':'This reminder is out of date'}</Text><Text style={styles.copy}>{unavailable?'Reconnect or reload your plan to find the saved item.':'The original time, date, or item no longer matches your saved plan. No other item was selected.'}</Text>{unavailable&&action('Retry saved plan',onRetry,true)}</View>:
        <View style={[styles.record,{backgroundColor:appearance.surface,borderColor:appearance.border}]}>
          <View style={styles.top}><QuestArtBadge id={target.kind==='task-reminder'?'agenda':'cards'} tone={appearance} inset compact/><Text style={[styles.kicker,{color:appearance.ink}]}>{target.kind==='task-reminder'?'AGENDA TASK':'STUDY SESSION'}</Text></View>
          <Text accessibilityRole="header" style={[styles.title,{color:appearance.ink}]}>{task?.title??study?.session.topic??'Study session'}</Text>
          {!!study&&<Text style={[styles.detail,{color:appearance.ink}]}>{study.card.title}</Text>}
          <Text style={[styles.detail,{color:appearance.ink}]}>{date?formatProjectDate(date):''}{clock?' · '+clock:''}{task?.duration_min?' · '+task.duration_min+' min':study?' · '+study.session.minutes+' min':''}</Text>
          <Text style={[styles.status,{color:appearance.ink}]} testID="planner-reminder-status">{task?(task.status==='done'?'Already done':task.status==='skipped'?'Skipped':'Pending'):study?.session.complete?'Already studied':'Not studied yet'}</Text>
        </View>}
      {!!review&&<Text style={styles.note}>Opening this alert did not complete anything, start a timer, or change your rewards.</Text>}
     </ScrollView>
     <View style={styles.footer}>{!!review&&action(task?'Open this task in Agenda':study?.focus?'Review study focus':'Open study card',onOpen,true)}{action('Return to previous screen',onClose)}</View>
    </View>
   </View>
 </Modal>;
}
const base=StyleSheet.create({
 overlay:{flex:1,backgroundColor:'#100b1ac9',justifyContent:'center',alignItems:'center',padding:12},
 sheet:{width:'100%',maxWidth:430,maxHeight:'88%',backgroundColor:blue.night,borderWidth:1,borderColor:blue.paperBorder,borderRadius:14,overflow:'hidden'},
 scroll:{flexGrow:0},content:{padding:12,gap:12},footer:{padding:12,gap:8,borderTopWidth:1,borderColor:blue.paperBorder},
 record:{gap:9,padding:14,borderWidth:1,borderRadius:12},top:{flexDirection:'row',alignItems:'center',gap:9},kicker:{fontSize:12,fontWeight:'800',letterSpacing:.7,flex:1},
 title:{fontSize:22,lineHeight:27,fontWeight:'800'},detail:{fontSize:14,lineHeight:20},status:{fontSize:13,fontWeight:'800',lineHeight:19},
 message:{backgroundColor:blue.paper,borderRadius:10,padding:13,gap:9},heading:{fontSize:19,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 note:{color:blue.cream,fontSize:13,lineHeight:19},action:{minHeight:48,padding:10,alignItems:'center',justifyContent:'center'},secondary:{borderWidth:1,borderRadius:8,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},secondaryText:{color:semantic.plan.ink,fontWeight:'800',fontSize:14,textAlign:'center'},
});
