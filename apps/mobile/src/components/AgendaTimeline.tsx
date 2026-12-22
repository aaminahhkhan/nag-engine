import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatProjectDate } from '@foundation/core';
import { agendaTimeline, type TimelineEntry } from '@foundation/core';
import type { HomeTaskItem, PrayerOccurrenceItem, ProjectCard } from '@foundation/core';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as buttons } from '../theme/blueHourButtons';

export default function AgendaTimeline({tasks,cards,prayers,today,timeZone,ready,onOpen}:{
  tasks:HomeTaskItem[]; cards:ProjectCard[]; prayers:PrayerOccurrenceItem[];
  today:string; timeZone:string; ready:boolean; onOpen:(entry:TimelineEntry)=>void;
}) {
  const entries=agendaTimeline(tasks,cards,prayers,today,timeZone);
  return <View testID="agenda-timeline" style={styles.root}>
    {!ready && <Text accessibilityLiveRegion="polite" style={review.streamMeta}>Some plans are still loading or unavailable. This is not the complete timeline yet.</Text>}
    {ready && !entries.length && <View style={review.panel}>
      <Text accessibilityRole="header" style={review.heading}>No scheduled items</Text>
      <Text style={review.body}>Add a task or link a study session from Cards.</Text>
    </View>}
    {entries.map((entry,index)=><View key={entry.key}>
      {(index===0 || entries[index-1].day!==entry.day) &&
        <Text accessibilityRole="header" style={styles.date}>{entry.day===today?'Today':formatProjectDate(entry.day)}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={'Open '+entry.title+' · '+entry.detail}
        onPress={()=>onOpen(entry)} style={({pressed})=>[review.panel,styles.entry,entry.status==='done'&&review.completed,pressed&&buttons.pressed]}>
        <View style={styles.clock}>
          <Text style={styles.time}>{entry.time??'Any time'}</Text>
          {!!entry.endTime && <Text style={review.body}>– {entry.endTime}</Text>}
        </View>
        <View style={styles.detail}>
          <Text style={[review.heading,entry.status==='done'&&review.completeTitle]}>{entry.title}</Text>
          <Text style={review.body}>{entry.detail}{entry.duration ? ' · '+entry.duration+' min':''}{entry.status!=='pending'?' · '+(entry.status==='done'?'Done':'Skipped'):''}</Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>
    </View>)}
  </View>;
}
const styles=StyleSheet.create({
  root:{gap:8},
  date:{color:blue.gold,fontSize:14,fontWeight:'800',paddingVertical:6},
  entry:{flexDirection:'row',alignItems:'center',minHeight:58,gap:10},
  clock:{width:66},
  time:{fontSize:15,fontWeight:'800',color:blue.ink},
  detail:{flex:1,minWidth:0,gap:2},
  arrow:{color:blue.secondary,fontSize:23},
});
