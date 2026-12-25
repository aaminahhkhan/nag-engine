import {usePaletteStyles} from '../theme/PlayerPalette';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatProjectDate } from '@foundation/core';
import { agendaTimeline, type TimelineEntry } from '@foundation/core';
import type { HomeTaskItem, PrayerOccurrenceItem, ProjectCard,ProtectedTime,NamedStudyBlock } from '@foundation/core';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as buttons } from '../theme/blueHourButtons';
import { visualSemantics as semantic } from '../theme/visualSemantics';

import {timelineEntryTone} from '../theme/timelineSemantics';

export type TimelineToggle={disabled:boolean;onPress:()=>void};
export default function AgendaTimeline({tasks,cards,prayers,today,timeZone,ready,onOpen,getToggle,projectError,onRetryProjects,protectedTimes=[],privateReminders=[],onProtectedTime,onPrivateReminders,onPlanPrayer,canPlanPrayer,focus,onClearFocus}:{
  tasks:HomeTaskItem[]; cards:ProjectCard[]; prayers:PrayerOccurrenceItem[];
  today:string; timeZone:string; ready:boolean; onOpen:(entry:TimelineEntry)=>void;
  focus?:{date:string;valid:boolean};onClearFocus?:()=>void;
  getToggle?:(entry:TimelineEntry)=>TimelineToggle|null;
  projectError?:string; onRetryProjects?:()=>void;protectedTimes?:ProtectedTime[];privateReminders?:NamedStudyBlock[];onProtectedTime?:()=>void;onPrivateReminders?:()=>void;onPlanPrayer?:(id:string)=>void;canPlanPrayer?:(id:string)=>boolean;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

  const allEntries=agendaTimeline(tasks,cards,prayers,today,timeZone,protectedTimes,privateReminders);
  const entries=focus?(focus.valid?allEntries.filter(row=>row.day===focus.date):[]):allEntries;
  return <View testID="agenda-timeline" style={styles.root}>
    <View style={styles.intro}>
      <Text accessibilityRole="header" style={styles.introHeading}>{focus?'Agenda for '+formatProjectDate(focus.date):'Today and ahead'}</Text>
      <Text style={styles.introCopy}>{focus?'Showing this saved calendar date. Unlinked study remains in Cards.':'Open a row for details. Only today’s tasks and study can be checked here.'}</Text>
      {focus&&<Pressable accessibilityRole="button" onPress={onClearFocus} style={[review.lightButton,styles.focusClear]}><Text style={review.actionText}>Show all dates</Text></Pressable>}
      {focus&&!focus.valid&&<Text accessibilityRole="alert" style={styles.invalid}>Your profile calendar changed. Show all dates to refresh the view.</Text>}
    </View>
    {(!focus||focus.valid)&&<View style={styles.actions}>
    {!!onProtectedTime&&<Pressable accessibilityRole="button" onPress={onProtectedTime} style={[review.lightButton,styles.managementAction,styles.careAction]}><Text style={[review.actionText,styles.managementText,styles.careActionText]}>Manage protected time</Text></Pressable>}
    {!!onPrivateReminders&&<Pressable accessibilityRole="button" onPress={onPrivateReminders} style={[review.lightButton,styles.managementAction,styles.privateAction]}><Text style={[review.actionText,styles.managementText,styles.privateActionText]}>Private reminders</Text></Pressable>}
    </View>}
    {!!projectError&&<View style={review.panel}>
      <Text accessibilityLiveRegion="polite" style={review.body}>{projectError}</Text>
      {!!onRetryProjects&&<Pressable accessibilityRole="button" onPress={onRetryProjects} style={({pressed})=>[review.lightButton,styles.retry,pressed&&buttons.pressed]}>
        <Text style={review.actionText}>Reload study plans</Text></Pressable>}
    </View>}
    {!ready && <Text accessibilityLiveRegion="polite" style={review.streamMeta}>Some plans are still loading or unavailable. This is not the complete timeline yet.</Text>}
    {ready && (!focus||focus.valid) && !entries.length && <View style={review.panel}>
      <Text accessibilityRole="header" style={review.heading}>{focus?'No saved Agenda entries on this date':'No scheduled items'}</Text>
      <Text style={review.body}>Add a task or link a study session from Cards.</Text>
    </View>}
    {entries.map((entry,index)=>{const toggle=getToggle?.(entry);const done=entry.status==='done';const tone=timelineEntryTone(entry);const ink=tone?{color:tone.ink}:undefined;const status=entry.status==='pending'?'':done?'Done':'Skipped';const prayerId=entry.prayerId;const planPrayer=entry.source==='prayer'&&prayerId&&canPlanPrayer?.(prayerId)&&onPlanPrayer;return <View key={entry.key}>
      {(index===0 || entries[index-1].day!==entry.day) &&
        <Text accessibilityRole="header" style={styles.date}>{entry.day===today?'Today':formatProjectDate(entry.day)}</Text>}
      <View style={[review.panel,styles.entry,tone&&{backgroundColor:tone.surface,borderColor:tone.border,borderLeftColor:tone.ink},!tone&&styles.taskEntry]}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Open '+entry.title+' · '+entry.detail+(status?' · '+status:'')}
        accessibilityHint={formatProjectDate(entry.day)+' · '+(entry.clockNeedsReview?'Time needs review':entry.time??(entry.source==='deadline'?'Due on this date':'Any time'))+(entry.endTime?' to '+entry.endTime:'')}
        onPress={()=>onOpen(entry)} style={({pressed})=>[styles.open,pressed&&buttons.pressed]}>
        <View style={styles.clock}>
          <Text style={[styles.time,ink]}>{entry.clockNeedsReview?'Review':entry.time??(entry.source==='deadline'?'Due':'Any time')}</Text>
          {!!entry.endTime && <Text style={[review.body,ink]}>– {entry.endTime}</Text>}
        </View>
        <View style={styles.detail}>
          <Text style={[review.heading,styles.entryTitle,ink]}>{entry.title}</Text>
          <Text style={[review.body,ink]}>{entry.detail}{entry.duration ? ' · '+entry.duration+' min':''}</Text>{!!status&&<Text style={[styles.status,ink]}>{status==='Done'?'✓ Done':'– Skipped'}</Text>}
        </View>
        <Text style={[styles.arrow,ink]}>›</Text>
      </Pressable>
      {toggle&&<Pressable accessibilityRole="checkbox" aria-checked={done} accessibilityLabel={(done?'Undo ':'Complete ')+(entry.source==='study'?'study: ':'task: ')+entry.title}
        accessibilityState={{checked:done,disabled:toggle.disabled}} disabled={toggle.disabled} onPress={toggle.onPress}
        style={({pressed})=>[styles.toggleTarget,toggle.disabled&&styles.disabled,pressed&&buttons.pressed]}>
        <View style={[styles.check,review.check,done&&styles.checkedDone]}>{done&&<Text style={review.checkMark}>✓</Text>}</View>
      </Pressable>}
      </View>
      {planPrayer&&<Pressable accessibilityRole="button" accessibilityLabel={'Plan time for '+entry.title} onPress={()=>onPlanPrayer!(prayerId!)} style={[review.lightButton,styles.prayerAction]}><Text style={review.actionText}>Plan a prayer break</Text></Pressable>}
    </View>;})}
  </View>;
}
const styles=StyleSheet.create({
  root:{gap:8},
  intro:{paddingHorizontal:4,gap:3},introHeading:{color:blue.cream,fontSize:18,fontWeight:'800'},introCopy:{color:blue.cream,fontSize:13,lineHeight:18},
  actions:{flexDirection:'row',gap:8},focusClear:{alignSelf:'flex-start',minHeight:44,justifyContent:'center'},invalid:{color:blue.cream,fontWeight:'700',fontSize:13,lineHeight:18},
  managementAction:{flex:1,minWidth:0,minHeight:44,justifyContent:'center',paddingHorizontal:6,paddingVertical:4},managementText:{fontSize:13,textAlign:'center'},
  date:{color:blue.gold,fontSize:14,fontWeight:'800',paddingVertical:6},
  entry:{flexDirection:'row',alignItems:'center',minHeight:58,gap:5,padding:8,borderLeftWidth:4},
  taskEntry:{borderLeftColor:blue.violet},entryTitle:{fontSize:16,lineHeight:21},status:{fontSize:12,fontWeight:'800'},
  open:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:7,minHeight:44},
  clock:{width:55,alignSelf:'center'},
  time:{fontSize:14,fontWeight:'800',color:blue.ink,fontVariant:['tabular-nums']},
  detail:{flex:1,minWidth:0,gap:2},
  arrow:{color:blue.secondary,fontSize:23},
  toggleTarget:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  check:{width:25,height:25,borderRadius:13,borderWidth:2,alignItems:'center',justifyContent:'center'},
  checkedDone:{backgroundColor:semantic.done.ink,borderColor:semantic.done.ink},
  disabled:{opacity:.5},
  retry:{minHeight:44,alignSelf:'flex-start',justifyContent:'center'},
  careAction:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},careActionText:{color:semantic.care.ink},
  privateAction:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.ink},privateActionText:{color:semantic.muted.ink},
  prayerAction:{minHeight:44,alignSelf:'flex-end',marginTop:5,justifyContent:'center'},
});

const paletteBase_review=review;
const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
