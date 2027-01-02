import {StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,validProjectDate,projectChecklistProgress,projectDeadlineState,type ProjectCard} from '@foundation/core';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const deadlinePresentation=(card:ProjectCard,today:string|null)=>{
 const deadline=projectDeadlineState(card,today);
 return deadline.kind==='past'?{label:Math.abs(deadline.days)+' '+(deadline.days===-1?'day':'days')+' past deadline',tone:semantic.deadline}
 :deadline.kind==='today'?{label:'Due today',tone:semantic.pending}
 :deadline.kind==='upcoming'?{label:deadline.days+' '+(deadline.days===1?'day':'days')+' left',tone:deadline.days<=7?semantic.pending:semantic.plan}
 :deadline.kind==='review'?{label:'Date needs review',tone:semantic.pending}
 :deadline.kind==='calendar-unavailable'?{label:'Calendar unavailable',tone:semantic.muted}
 :null;
};
const checklistLabel=(summary:ReturnType<typeof projectChecklistProgress>)=>summary?summary.count+' of '+summary.total+(summary.kind==='chapters'?' chapters reviewed':' steps checked'):null;
const checkInLabel=(card:ProjectCard,today:string|null)=>!card.completed&&!card.archived&&card.checkInOn&&validProjectDate(card.checkInOn)
 ?'X check-in: '+formatProjectDate(card.checkInOn)+(today===card.checkInOn?' · Today':today&&validProjectDate(today)&&card.checkInOn<today?' · Date passed':''):null;
export function cardStatusHint(card:ProjectCard,today:string|null){
 return [card.dueDate?'Deadline: '+formatProjectDate(card.dueDate):'No deadline set',deadlinePresentation(card,today)?.label,card.important===true?'Marked important':null,checklistLabel(projectChecklistProgress(card,today)),checkInLabel(card,today)].filter(Boolean).join('. ');
}
export default function ProjectCardStatus({card,today,showProgress=true,checkInFirst=false}:{card:ProjectCard;today:string|null;showProgress?:boolean;checkInFirst?:boolean}){
 const s=usePaletteStyles(base);
 const status=deadlinePresentation(card,today);
 const summary=showProgress?projectChecklistProgress(card,today):null;
 const label=checklistLabel(summary);
 return <View style={s.root} testID="card-saved-status">
  {checkInFirst&&!!checkInLabel(card,today)&&<Text testID="card-check-in-date" style={[s.checkIn,s.checkInFirst]}>{checkInLabel(card,today)}</Text>}
  <View style={s.deadline}>
   <Text style={[s.date,{color:card.completed?semantic.done.ink:card.kind==='exam'?semantic.plan.ink:semantic.care.ink}]}>{card.dueDate?'Deadline: '+formatProjectDate(card.dueDate):'No deadline set'}</Text>
   {card.important===true&&<Text testID="card-important" style={[s.chip,{color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border}]}>★ Important</Text>}
   {!!status&&<Text testID="card-deadline-state" style={[s.chip,{color:status.tone.ink,backgroundColor:status.tone.surface,borderColor:status.tone.border}]}>{status.label}</Text>}
  </View>
  {!checkInFirst&&!!checkInLabel(card,today)&&<Text testID="card-check-in-date" style={s.checkIn}>{checkInLabel(card,today)}</Text>}
  {!!summary&&!!label&&<View style={s.progress}>
   <Text style={s.progressLabel}>{label}</Text>
   <View accessibilityRole="progressbar" accessibilityLabel="Saved checklist progress" accessibilityValue={{min:0,max:summary.total,now:summary.count,text:label}} aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.count} aria-valuetext={label} style={s.track}>
    <View testID="saved-checklist-fill" style={[s.fill,{width:(summary.count/summary.total*100)+'%'}]}/>
   </View>
  </View>}
 </View>;
}
const base=StyleSheet.create({
 root:{gap:6,minWidth:0},deadline:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5},
 checkInFirst:{fontSize:14,lineHeight:19},checkIn:{fontSize:12,lineHeight:17,fontWeight:'700',color:semantic.care.ink},
 date:{fontSize:13,lineHeight:18,fontWeight:'600'},
 chip:{fontSize:11,lineHeight:16,fontWeight:'800',borderWidth:1,borderRadius:5,paddingHorizontal:6,paddingVertical:2},
 progress:{gap:4},progressLabel:{fontSize:12,lineHeight:17,fontWeight:'700',color:semantic.done.ink},
 track:{height:8,backgroundColor:semantic.done.surface,borderWidth:1,borderColor:semantic.done.border,borderRadius:5,overflow:'hidden'},
 fill:{height:'100%',backgroundColor:semantic.done.ink,borderRadius:3},
});
