import {usePaletteStyles} from '../theme/PlayerPalette';
import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type WeeklyOverviewDay} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function WeeklyOverviewPanel({days,zone,stale,selectedDay,onClose,onTimeline,onCards}:{
 days:WeeklyOverviewDay[];zone:string;stale:boolean;selectedDay?:string;onClose:()=>void;onTimeline:()=>void;onCards:()=>void;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [expanded,setExpanded]=useState<string|null>(selectedDay??null);
 const shown=selectedDay?days.filter(d=>d.day===selectedDay):days;
 const action=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label}
  onPress={onPress} style={({pressed})=>[styles.button,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={styles.panel} testID={selectedDay?"dated-life-overview":"weekly-life-overview"}>
  <Text accessibilityRole="header" style={styles.title}>{selectedDay?"Your plan for "+formatProjectDate(selectedDay):"Your next seven days"}</Text>
  {stale||days.length!==7||!shown.length?<Text style={styles.copy}>Your saved calendar changed or couldn’t load. Close this and ask again after refreshing.</Text>:<>
   <Text style={styles.copy}>{selectedDay?'Saved times · '+zone:formatProjectDate(days[0].day)+' – '+formatProjectDate(days[6].day)+' · '+zone}</Text>
   <Text style={styles.copy}>{selectedDay?'Saved tasks, study, protected time, private reminders and deadlines. Prayer tracking is separate.':'Saved Agenda tasks, study blocks (including unlinked ones), protected time, private reminders and deadlines. Prayer tracking stays separate. No plan or reminder changes here.'}</Text>
   {shown.map(day=><View key={day.day} style={styles.day} testID={'week-day-'+day.day}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Details for '+formatProjectDate(day.day)} accessibilityState={{expanded:expanded===day.day}}
     onPress={()=>setExpanded(v=>v===day.day?null:day.day)} style={styles.dayHead}>
      <Text style={styles.date}>{formatProjectDate(day.day)}{day.day===days[0].day?' · Today':''}</Text><Text style={styles.date}>{expanded===day.day?'−':'+'}</Text>
    </Pressable>
    {day.entries.length===0?<Text style={styles.copy}>No saved entries</Text>:<>
     <Text style={styles.copy}>{day.openTasks} open task{day.openTasks===1?'':'s'} · {day.checkedTasks} checked{day.skippedTasks?' · '+day.skippedTasks+' skipped':''}</Text>
     <Text style={styles.copy}>{day.studyBlocks} study block{day.studyBlocks===1?'':'s'} · {day.studyMinutes} min left · {day.protectedWindows} protected · {day.deadlines} deadline{day.deadlines===1?'':'s'}</Text>
     {expanded===day.day&&day.entries.map(row=><View key={row.key} style={styles.detail}>
      <Text style={styles.date}>{row.time??(row.clockNeedsReview?'Clock needs review':'No time chosen')} · {row.title}</Text>
      <Text style={styles.copy}>{row.detail}{row.duration!=null?' · '+row.duration+' min':''}{row.status==='done'?' · Checked':row.status==='skipped'?' · Skipped':''}</Text>
     </View>)}
    </>}
   </View>)}
   {action('Open Agenda timeline',onTimeline)}
   {action('Open study and project cards',onCards)}
  </>}
  {action(selectedDay?'Close day overview':'Close weekly overview',onClose)}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 title:{color:blue.ink,fontSize:18,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:19},
 date:{color:blue.ink,fontWeight:'800',fontSize:14},day:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:5,gap:4},
 dayHead:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
 detail:{backgroundColor:'#fffbf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,padding:8,gap:3},
 button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'}
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
