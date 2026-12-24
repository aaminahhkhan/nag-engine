import {usePaletteStyles} from '../theme/PlayerPalette';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatProjectDate } from '@foundation/core';
import { agendaTimeline, type TimelineEntry } from '@foundation/core';
import type { HomeTaskItem, PrayerOccurrenceItem, ProjectCard,ProtectedTime,NamedStudyBlock } from '@foundation/core';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as buttons } from '../theme/blueHourButtons';

export type TimelineToggle={disabled:boolean;onPress:()=>void};
export default function AgendaTimeline({tasks,cards,prayers,today,timeZone,ready,onOpen,getToggle,projectError,onRetryProjects,protectedTimes=[],privateReminders=[],onProtectedTime,onPrivateReminders,onPlanPrayer,canPlanPrayer}:{
  tasks:HomeTaskItem[]; cards:ProjectCard[]; prayers:PrayerOccurrenceItem[];
  today:string; timeZone:string; ready:boolean; onOpen:(entry:TimelineEntry)=>void;
  getToggle?:(entry:TimelineEntry)=>TimelineToggle|null;
  projectError?:string; onRetryProjects?:()=>void;protectedTimes?:ProtectedTime[];privateReminders?:NamedStudyBlock[];onProtectedTime?:()=>void;onPrivateReminders?:()=>void;onPlanPrayer?:(id:string)=>void;canPlanPrayer?:(id:string)=>boolean;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  const entries=agendaTimeline(tasks,cards,prayers,today,timeZone,protectedTimes,privateReminders);
  return <View testID="agenda-timeline" style={styles.root}>
    <View style={styles.actions}>
    {!!onProtectedTime&&<Pressable accessibilityRole="button" onPress={onProtectedTime} style={[review.lightButton,styles.retry]}><Text style={review.actionText}>Manage protected time</Text></Pressable>}
    {!!onPrivateReminders&&<Pressable accessibilityRole="button" onPress={onPrivateReminders} style={[review.lightButton,styles.retry]}><Text style={review.actionText}>Private reminders</Text></Pressable>}
    </View>
    {!!projectError&&<View style={review.panel}>
      <Text accessibilityLiveRegion="polite" style={review.body}>{projectError}</Text>
      {!!onRetryProjects&&<Pressable accessibilityRole="button" onPress={onRetryProjects} style={({pressed})=>[review.lightButton,styles.retry,pressed&&buttons.pressed]}>
        <Text style={review.actionText}>Reload study plans</Text></Pressable>}
    </View>}
    {!ready && <Text accessibilityLiveRegion="polite" style={review.streamMeta}>Some plans are still loading or unavailable. This is not the complete timeline yet.</Text>}
    {ready && !entries.length && <View style={review.panel}>
      <Text accessibilityRole="header" style={review.heading}>No scheduled items</Text>
      <Text style={review.body}>Add a task or link a study session from Cards.</Text>
    </View>}
    {entries.map((entry,index)=>{const toggle=getToggle?.(entry);const done=entry.status==='done';const prayerId=entry.prayerId;const planPrayer=entry.source==='prayer'&&prayerId&&canPlanPrayer?.(prayerId)&&onPlanPrayer;return <View key={entry.key}>
      {(index===0 || entries[index-1].day!==entry.day) &&
        <Text accessibilityRole="header" style={styles.date}>{entry.day===today?'Today':formatProjectDate(entry.day)}</Text>}
      <View style={[review.panel,styles.entry,done&&review.completed]}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Open '+entry.title+' · '+entry.detail}
        onPress={()=>onOpen(entry)} style={({pressed})=>[styles.open,pressed&&buttons.pressed]}>
        <View style={styles.clock}>
          <Text style={styles.time}>{entry.clockNeedsReview?'Review':entry.time??'Any time'}</Text>
          {!!entry.endTime && <Text style={review.body}>– {entry.endTime}</Text>}
        </View>
        <View style={styles.detail}>
          <Text style={[review.heading,entry.status==='done'&&review.completeTitle]}>{entry.title}</Text>
          <Text style={review.body}>{entry.detail}{entry.duration ? ' · '+entry.duration+' min':''}{entry.status!=='pending'?' · '+(entry.status==='done'?'Done':'Skipped'):''}</Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>
      {toggle&&<Pressable accessibilityRole="checkbox" aria-checked={done} accessibilityLabel={(done?'Undo ':'Complete ')+(entry.source==='study'?'study: ':'task: ')+entry.title}
        accessibilityState={{checked:done,disabled:toggle.disabled}} disabled={toggle.disabled} onPress={toggle.onPress}
        style={({pressed})=>[styles.toggleTarget,toggle.disabled&&styles.disabled,pressed&&buttons.pressed]}>
        <View style={[styles.check,review.check,done&&review.checked]}>{done&&<Text style={review.checkMark}>✓</Text>}</View>
      </Pressable>}
      </View>
      {planPrayer&&<Pressable accessibilityRole="button" accessibilityLabel={'Plan time for '+entry.title} onPress={()=>onPlanPrayer!(prayerId!)} style={[review.lightButton,styles.prayerAction]}><Text style={review.actionText}>Plan a prayer break</Text></Pressable>}
    </View>;})}
  </View>;
}
const styles=StyleSheet.create({
  root:{gap:8},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
  date:{color:blue.gold,fontSize:14,fontWeight:'800',paddingVertical:6},
  entry:{flexDirection:'row',alignItems:'center',minHeight:58,gap:5,padding:8},
  open:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:7,minHeight:44},
  clock:{width:55},
  time:{fontSize:15,fontWeight:'800',color:blue.ink},
  detail:{flex:1,minWidth:0,gap:2},
  arrow:{color:blue.secondary,fontSize:23},
  toggleTarget:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  check:{width:25,height:25,borderRadius:13,borderWidth:2,alignItems:'center',justifyContent:'center'},
  disabled:{opacity:.5},
  retry:{minHeight:44,alignSelf:'flex-start',justifyContent:'center'},
  prayerAction:{minHeight:44,alignSelf:'flex-end',marginTop:5,justifyContent:'center'},
});

const paletteBase_review=review;
const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
