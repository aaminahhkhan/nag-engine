import {usePaletteStyles} from '../theme/PlayerPalette';
import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,outstandingDaySections,type WeeklyOverviewDay,type WeeklyOverviewEntry} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {timelineEntryTone} from '../theme/timelineSemantics';

export default function WeeklyOverviewPanel({days,zone,stale,selectedDay,outstanding=false,onClose,onTimeline,onCards}:{
 days:WeeklyOverviewDay[];zone:string;stale:boolean;selectedDay?:string;outstanding?:boolean;onClose:()=>void;onTimeline:(date?:string)=>void;onCards:()=>void;
}){
 const buttons=usePaletteStyles(paletteBase_buttons);
 const styles=usePaletteStyles(paletteBase_styles);
 const [expanded,setExpanded]=useState<string|null>(selectedDay??null);
 const [showRecorded,setShowRecorded]=useState(false);
 const shown=selectedDay?days.filter(d=>d.day===selectedDay):days;
 const focusedDate=selectedDay??expanded??undefined;
 const unavailable=stale||days.length!==7||!shown.length;
 const action=(label:string,onPress:()=>void,primary=false,hint?:string)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
  onPress={onPress} style={({pressed})=>[primary?styles.primary:styles.button,pressed&&buttons.pressed]}><Text style={primary?buttons.label:styles.buttonLabel}>{label}</Text></Pressable>;
 const renderActions=()=> <View style={styles.actionGroup} testID="week-overview-actions">
    <Text style={styles.actionHint}>{focusedDate?'Open '+formatProjectDate(focusedDate)+' in Agenda':'Choose a day below, or open all dates in Agenda.'}</Text>
    {action('Open Agenda timeline',()=>onTimeline(focusedDate),true,focusedDate?'Open only '+formatProjectDate(focusedDate):'Open the full timeline')}
    {action('Open study and project cards',onCards)}
   </View>;
 const renderRow=(row:WeeklyOverviewEntry)=>{
       const tone=timelineEntryTone(row);const ink=tone?{color:tone.ink}:undefined;
       return <View key={row.key} testID={'week-entry-'+row.source} style={[styles.detail,tone?{backgroundColor:tone.surface,borderColor:tone.border,borderLeftColor:tone.ink}:styles.taskDetail]}>
        <Text style={[styles.date,ink]}>{row.time??(row.clockNeedsReview?'Clock needs review':row.source==='deadline'?'Due this date':'No time chosen')} · {row.title}</Text>
        <Text style={[styles.copy,ink]}>{row.detail}{row.duration!=null?' · '+row.duration+' min':''}{row.status==='done'?' · Checked':row.status==='skipped'?' · Skipped':''}</Text>
        {row.endTime&&<Text style={[styles.detailNote,ink]}>Until {row.endTime}</Text>}
        {row.source==='study'&&row.linkedToAgenda===false&&<Text style={[styles.detailNote,ink]}>In Cards only · not linked to Agenda</Text>}
       </View>;
 };
 return <View style={styles.panel} testID={outstanding?"outstanding-day-overview":selectedDay?"dated-life-overview":"weekly-life-overview"}>
  <View style={styles.header}>
   <View style={styles.headerRow}><Text style={styles.kicker}>SAVED PLAN · READ ONLY</Text><Pressable accessibilityRole="button" accessibilityLabel={selectedDay?'Close day overview':'Close weekly overview'} onPress={onClose} style={styles.close}><Text style={styles.buttonLabel}>Close</Text></Pressable></View>
   <Text accessibilityRole="header" style={styles.title}>{outstanding?"Still open today":selectedDay?"Your plan for "+formatProjectDate(selectedDay):"Your next seven days"}</Text>
   {!unavailable&&<Text style={styles.copy}>{selectedDay?'Saved times · '+zone:formatProjectDate(days[0].day)+' – '+formatProjectDate(days[6].day)+' · '+zone}</Text>}
   <Text style={styles.copy}>{outstanding?'Saved work for this date only. Prayer, recall practice and care tracking are separate. Fixed time is not unfinished work.':'Nothing moves here. Prayer tracking is separate; study not linked to Agenda stays in Cards.'}</Text>
  </View>
  {unavailable?<View style={styles.warning}><Text accessibilityRole="alert" style={styles.copy}>Your saved calendar changed or couldn’t load. Close this and ask again after refreshing.</Text></View>:<>
   {!focusedDate&&renderActions()}
   {outstanding&&shown[0]?(()=>{
    const {work,schedule,recorded,taskCount,studyCount,deadlineCount}=outstandingDaySections(shown[0]);
    return <View style={styles.dueBody}>
     <View style={styles.dueHero}><Text accessibilityRole="header" style={styles.dueTitle}>{work.length?work.length+' open '+(work.length===1?'item':'items'):'No open saved work'}</Text>
      <Text style={styles.dueCopy}>{taskCount} task{taskCount===1?'':'s'} · {studyCount} study · {deadlineCount} deadline{deadlineCount===1?'':'s'}</Text>
      <Text style={styles.dueCopy}>{work.length?'These are saved for today, not a suggested workload.':'This doesn’t mean all of your time is free.'}</Text>
     </View>
     {work.map(renderRow)}
     {schedule.length>0&&<View style={styles.dueSchedule}><Text accessibilityRole="header" style={styles.date}>Fixed time & reminders</Text><Text style={styles.copy}>Saved schedule, not a completion check.</Text>{schedule.map(renderRow)}</View>}
     {renderActions()}
     {recorded.length>0&&<View style={styles.dueSchedule}>
      {action((showRecorded?'Hide':'Show')+' checked or skipped ('+recorded.length+')',()=>setShowRecorded(v=>!v))}
      {showRecorded&&recorded.map(renderRow)}
     </View>}
    </View>;
   })():shown.map(day=>{
    const isOpen=expanded===day.day;
    return <View key={day.day} style={[styles.day,isOpen&&styles.daySelected]} testID={'week-day-'+day.day}>
     <Pressable accessibilityRole="button" accessibilityLabel={'Details for '+formatProjectDate(day.day)} aria-expanded={isOpen} accessibilityState={{expanded:isOpen}}
      onPress={()=>setExpanded(v=>v===day.day?null:day.day)} style={[styles.dayHead,isOpen&&styles.dayHeadSelected]}>
       <Text style={[styles.date,isOpen&&styles.selectedInk]}>{formatProjectDate(day.day)}{day.day===days[0].day?' · Today':''}</Text>
       <Text style={[styles.date,isOpen&&styles.selectedInk]}>{isOpen?'−':'+'}</Text>
     </Pressable>
     {focusedDate===day.day&&renderActions()}
     {day.entries.length===0?<Text style={styles.empty}>No saved entries</Text>:<>
      <View style={styles.summaries}>
       <View style={styles.taskSummary}><Text style={styles.taskSummaryText}>{day.openTasks} open task{day.openTasks===1?'':'s'} · {day.checkedTasks} checked{day.skippedTasks?' · '+day.skippedTasks+' skipped':''}</Text></View>
       <View style={styles.planSummary}><Text style={styles.planSummaryText}>{day.studyBlocks} study block{day.studyBlocks===1?'':'s'} · {day.studyMinutes} min left · {day.protectedWindows} protected · {day.deadlines} deadline{day.deadlines===1?'':'s'}</Text></View>
      </View>
      {isOpen&&day.entries.map(renderRow)}
     </>}
    </View>;
   })}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12,padding:9,gap:8},
 header:{backgroundColor:blue.paper,borderRadius:8,padding:10,gap:4,borderWidth:1,borderColor:blue.paperBorder},
 headerRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},close:{minHeight:44,minWidth:44,paddingHorizontal:6,justifyContent:'center',alignItems:'center'},kicker:{color:blue.secondary,fontSize:10,fontWeight:'800',letterSpacing:1},title:{color:blue.ink,fontSize:18,lineHeight:23,fontWeight:'800'},
 copy:{color:blue.secondary,fontSize:13,lineHeight:18},date:{color:blue.ink,fontWeight:'800',fontSize:14,lineHeight:20},
 dueBody:{gap:8},dueHero:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8,padding:10,gap:4},dueTitle:{fontSize:21,lineHeight:27,fontWeight:'800',color:semantic.pending.ink},dueCopy:{fontSize:13,lineHeight:18,color:semantic.pending.ink},dueSchedule:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:8,gap:6},
 warning:{backgroundColor:semantic.pending.surface,borderRadius:8,padding:10},
 actionGroup:{gap:6,padding:8,borderRadius:8,backgroundColor:blue.night,borderWidth:1,borderColor:blue.tileBorder},
 actionHint:{color:blue.cream,fontSize:12,lineHeight:17,fontWeight:'700'},
 primary:{...buttons.primary,minHeight:44,paddingHorizontal:8,paddingVertical:6,justifyContent:'center',alignItems:'center'},
 button:{...buttons.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},buttonLabel:{color:blue.ink,fontSize:13,fontWeight:'700',textAlign:'center'},
 day:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:7,gap:5},
 daySelected:{borderColor:semantic.plan.ink,borderWidth:2,padding:6},
 dayHead:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,paddingHorizontal:6,borderRadius:5},
 dayHeadSelected:{backgroundColor:semantic.plan.surface},selectedInk:{color:semantic.plan.ink},
 summaries:{gap:4},taskSummary:{backgroundColor:'#fffaf0',borderRadius:4,padding:5},taskSummaryText:{color:blue.ink,fontSize:12,lineHeight:17,fontWeight:'700'},
 planSummary:{backgroundColor:semantic.plan.surface,borderRadius:4,padding:5},planSummaryText:{color:semantic.plan.ink,fontSize:12,lineHeight:17},
 empty:{color:blue.secondary,fontSize:13,lineHeight:18,paddingHorizontal:6,paddingBottom:5},
 detail:{borderWidth:1,borderLeftWidth:4,borderRadius:6,padding:8,gap:3},
 taskDetail:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderLeftColor:blue.violet},
 detailNote:{color:blue.secondary,fontSize:12,lineHeight:17,fontWeight:'700'},
});
const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
