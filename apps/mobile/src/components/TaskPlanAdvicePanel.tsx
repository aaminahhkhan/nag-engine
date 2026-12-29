import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type PlanAdviceNote} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import type {TaskPlanAdvisor} from '../lib/useTaskPlanAdvice';
const time=(mins:number)=>mins>=60?Math.floor(mins/60)+'h'+(mins%60?' '+mins%60+'m':''):mins+' min';
function wording(note:PlanAdviceNote){
 switch(note.kind){
  case 'long':return '“'+note.title+'” is '+time(note.minutes)+'. That’s a long stretch. Maybe break it into smaller pieces?';
  case 'future_capacity':return 'On '+formatProjectDate(note.day)+', the known estimates add up to '+time(note.plannedMinutes)+', but at most '+time(note.availableMinutes)+(note.scope==='saved-one-offs'?' is unreserved by the checked one-off tasks and personal/study windows.':' is unreserved in the saved day.')+' Consider splitting the work across dates.';
  case 'capacity':return 'The known estimates for today add up to '+time(note.plannedMinutes)+', but at most '+time(note.availableMinutes)+' remains'+(note.reservedMinutes?' after your saved commitments':' before the profile day ends')+'. Maybe split it across days?';
  case 'heavy':return 'This would put '+note.planned+' saved tasks on today’s plan. You checked off '+note.recentDone+' across the previous seven closed days ('+(note.recentDone/7).toFixed(1)+' per day). That’s over twice the recent daily average.';
  case 'history':return note.consecutiveSkips&&note.consecutiveSkips>1?
    '“'+note.title+'” was marked skipped on '+formatProjectDate(note.day)+'. That’s '+note.consecutiveSkips+' recent comparable entries. Maybe start with just one small part this time.':
    '“'+note.title+'” ('+time(note.minutes)+') was marked skipped on '+formatProjectDate(note.day)+'. You can try a smaller step this time if that helps.';
 }
}
/** Single understated section, with an explicit non-blocking second choice.
 * Warnings are factual estimates, not scolding or a reward mechanic. */
export default function TaskPlanAdvicePanel({advisor}:{advisor:TaskPlanAdvisor}){
 const s=usePaletteStyles(styles);
 if(!advisor.enabled)return null;
 const report=advisor.report;
 const notes=report?.notes??advisor.localLong.map(row=>({kind:'long' as const,...row}));
 // Keep an idle draft compact. Expand only for an actual check or warning;
 // the title and primary decision need to fit together on a narrow phone.
 if(!report&&!advisor.checking&&!advisor.failure&&!notes.length)return <View testID="task-plan-advice"><Pressable accessibilityRole="button" accessibilityLabel="Check plan with X" onPress={()=>void advisor.check()} style={s.idle}>
    <Text style={s.linkText}>Check plan with X</Text>
  </Pressable></View>;
 const capacity=report?.capacity;
 const partial=report&&(report.todayRequested&&((!report.weekChecked&&!report.weekPaced)||!report.capacityChecked)||report.pastChecked<report.pastRequested||(report.futureRequested?.length??0)>(report.futureCapacities?.length??0));
 return <View testID="task-plan-advice" style={[s.root,notes.length>0&&s.attention]}>
  <View style={s.head}><Text style={s.kicker}>X · PLAN CHECK</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={report?'Refresh plan check':'Check plan with X'} disabled={advisor.checking} onPress={()=>void advisor.check()} style={s.link}>
   <Text style={s.linkText}>{advisor.checking?'Checking…':report?'Check again':'Check plan'}</Text>
  </Pressable></View>
  {advisor.checking?<Text accessibilityLiveRegion="polite" style={s.copy}>Checking the saved day and recent entries. Nothing has been added.</Text>:
   advisor.failure?<Text accessibilityLiveRegion="polite" style={s.copy}>{advisor.failure}</Text>:
   notes.length?<>
    <Text accessibilityRole="header" style={s.heading}>A little much?</Text>
    {notes.map((note,i)=><Text key={note.kind+':'+i} style={s.copy}>{wording(note)}</Text>)}
    {!!report&&<Text style={s.subtle}>Edit the task, or keep it as written. You choose. No penalty.</Text>}
   </>:report?<Text accessibilityLiveRegion="polite" style={s.copy}>No confirmed concern from the available records. Your plan is still yours.</Text>:<Text style={s.subtle}>Check the estimates against your saved day and recent work before adding.</Text>}
  {!!capacity&&<View style={s.budget} testID="task-plan-capacity">
   <View style={s.metrics}><View style={[s.metric,s.available]}><Text style={s.metricLabel}>Unreserved</Text><Text style={s.metricValue}>{time(capacity.availableMinutes)}</Text></View><View style={[s.metric,s.reserved]}><Text style={s.metricLabel}>Reserved</Text><Text style={s.metricValue}>{time(capacity.reservedMinutes)}</Text></View></View>
   <Text style={s.subtle}>{time(capacity.draftMinutes)} new + {time(capacity.taskMinutes)} saved tasks + {time(capacity.studyMinutes)} untimed study. Saved fixed times are counted once where they overlap. Other commitments may take more time.</Text>
   {!!capacity.unknownEstimates&&<Text style={s.subtle}>{capacity.unknownEstimates} open {capacity.unknownEstimates===1?'item has':'items have'} no estimate. More time may be needed.</Text>}
  </View>}
  {!!report?.futureCapacities?.length&&<View testID="task-plan-future-capacity" style={s.budget}>
   <Text style={s.kicker}>SAVED FUTURE DATES</Text>
   {report.futureCapacities.map(day=><View key={day.day} testID={'task-plan-capacity-'+day.day} style={[s.metric,s.reserved]}>
    <Text style={s.dateLabel}>{formatProjectDate(day.day)}{day.scope==='saved-one-offs'?' · Later plan':''}</Text>
    <Text style={s.copy}>{time(day.plannedMinutes)} known work · {time(day.availableMinutes)} unreserved ceiling</Text>
    <Text style={s.subtle}>{time(day.draftMinutes)} new · {time(day.taskMinutes)} saved flexible tasks · {time(day.studyMinutes)} untimed study · {time(day.reservedMinutes)} reserved</Text>
    {!!day.unknownEstimates&&<Text style={s.subtle}>{day.unknownEstimates} item{day.unknownEstimates===1?'':'s'} without an estimate.</Text>}
   </View>)}
   {!!report.futureCapacities.some(day=>day.scope==='saved-one-offs')&&<Text style={s.subtle}>Later dates check saved one-offs plus personal, study and private reminder windows. Routine tasks beyond the loaded week are not included.</Text>}
   <Text style={s.subtle}>Unreserved time is not confirmed availability; sleep, travel or routines may need more time.</Text>
  </View>}
  {!!report?.futureRequested?.some(day=>!report.futureCapacities?.some(value=>value.day===day))&&<Text style={s.subtle}>Future time could not be checked for {report.futureRequested.filter(day=>!report.futureCapacities?.some(value=>value.day===day)).map(formatProjectDate).join(' · ')}.</Text>}
  {!!partial&&<Text style={s.subtle}>Some history or time details are unavailable. I won’t guess about them.</Text>}
 </View>;
}
const styles=StyleSheet.create({
 idle:{minHeight:44,justifyContent:'center',alignItems:'center',borderRadius:6,borderColor:semantic.plan.border,borderWidth:1,backgroundColor:semantic.plan.surface},
 root:{padding:9,gap:5,borderRadius:8,borderColor:semantic.plan.border,borderWidth:1,backgroundColor:semantic.plan.surface},
 attention:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},kicker:{color:blue.secondary,fontWeight:'800',fontSize:10,letterSpacing:0.6,flexShrink:1},
 link:{minHeight:44,minWidth:78,justifyContent:'center',paddingHorizontal:5,alignItems:'flex-end'},linkText:{color:semantic.paperLink,fontWeight:'800',fontSize:13},
 budget:{gap:5},metrics:{flexDirection:'row',gap:6},metric:{flex:1,minWidth:0,padding:7,borderRadius:6,borderWidth:1},available:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},reserved:{backgroundColor:blue.paper,borderColor:blue.paperBorder},metricLabel:{fontSize:11,color:blue.secondary,fontWeight:'700'},metricValue:{fontSize:19,lineHeight:23,color:blue.ink,fontWeight:'800'},
 dateLabel:{fontSize:14,fontWeight:'800',color:blue.ink},heading:{fontSize:17,lineHeight:21,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:20,color:blue.ink},subtle:{fontSize:12,lineHeight:17,color:blue.secondary},
});
