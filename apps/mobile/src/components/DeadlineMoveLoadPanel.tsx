import {StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type DeadlineMoveLoad} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';

/** The destination dates are a comparison of the saved unfinished study
 * blocks only. Never present these minutes as available free time. */
export default function DeadlineMoveLoadPanel({load,stale}:{load:DeadlineMoveLoad;stale:boolean}){
 const s=usePaletteStyles(base);
 return <View style={s.panel} testID="deadline-move-load">
   <Text accessibilityRole="header" style={s.heading}>Study load on chosen dates</Text>
   <Text style={s.sub}>All unfinished saved study blocks, including those hidden from Agenda. Tasks, rest and available hours are not checked here.</Text>
   {stale?<View style={s.warning}><Text accessibilityLiveRegion="polite" style={s.warningText}>The saved study load changed. Go back and review your dates again. Nothing was saved.</Text></View>:load.days.map(d=><View key={d.day} style={[s.day,d.examDay&&s.exam]} testID={'deadline-load-'+d.day}>
     <View style={s.top}><View style={s.dateWrap}><Text style={s.date}>{formatProjectDate(d.day)}</Text>{d.examDay&&<Text style={s.examLabel}>NEW EXAM DAY</Text>}</View>
       <View style={s.totalWrap}><Text style={s.total}>{d.existingMinutes+d.movingMinutes} min</Text><Text style={s.caption}>AFTER MOVES</Text></View></View>
     <View style={s.breakdown}>
       <View style={s.existing}><Text style={s.existingText}>{d.existingMinutes} min</Text><Text style={s.existingCopy}>{d.existingCount} saved {d.existingCount===1?'block':'blocks'}</Text></View>
       <View style={s.moving}><Text style={s.movingText}>+{d.movingMinutes} min</Text><Text style={s.movingCopy}>{d.movingCount} moved {d.movingCount===1?'block':'blocks'}</Text></View>
     </View>
     {d.otherDeadlines.length>0&&<View style={s.other}><Text style={s.warningTitle}>{d.otherDeadlines.length===1?'Another deadline':'Other deadlines'}</Text>{d.otherDeadlines.map(item=><Text key={item.id} style={s.warningText}>{item.title} · {item.kind==='exam'?'Exam':'Project'}</Text>)}</View>}
     {d.examDay&&d.movingCount>0&&<Text style={s.warningText}>You chose study on the new exam day. Check whether that fits.</Text>}
     {d.existingMinutes+d.movingMinutes>1440&&<Text accessibilityLiveRegion="polite" style={s.warningText}>More than 24 hours of study on this date. Consider spreading these blocks out.</Text>}
   </View>)}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,padding:10,gap:9},
 heading:{fontSize:17,fontWeight:'800',lineHeight:23,color:blue.ink},sub:{fontSize:13,lineHeight:18,color:blue.secondary},
 day:{borderRadius:9,borderWidth:1,borderColor:meaning.plan.border,backgroundColor:meaning.plan.surface,padding:9,gap:7},
 exam:{borderColor:meaning.pending.border,backgroundColor:meaning.pending.surface},
 top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6},
 dateWrap:{flex:1,minWidth:0,gap:2},date:{fontSize:15,fontWeight:'800',color:blue.ink},
 totalWrap:{alignItems:'flex-end'},total:{fontSize:21,lineHeight:26,fontWeight:'800',color:blue.ink,fontVariant:['tabular-nums']},caption:{fontSize:10,fontWeight:'800',letterSpacing:.4,color:blue.secondary},
 examLabel:{fontSize:10,fontWeight:'800',letterSpacing:.4,color:meaning.pending.ink},
 breakdown:{flexDirection:'row',gap:6},
 existing:{flex:1,minWidth:0,borderRadius:7,padding:7,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,gap:2},
 existingText:{color:blue.ink,fontSize:14,fontWeight:'800'},existingCopy:{color:blue.secondary,fontSize:11,lineHeight:15},
 moving:{flex:1,minWidth:0,borderRadius:7,padding:7,backgroundColor:meaning.care.surface,borderColor:meaning.care.border,borderWidth:1,gap:2},
 movingText:{color:meaning.care.ink,fontSize:14,fontWeight:'800'},movingCopy:{color:meaning.care.ink,fontSize:11,lineHeight:15},
 other:{borderTopWidth:1,borderColor:meaning.pending.border,paddingTop:6,gap:3},warningTitle:{fontWeight:'800',fontSize:12,color:meaning.pending.ink},
 warning:{borderRadius:8,padding:9,backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1},warningText:{fontSize:12,lineHeight:17,color:meaning.pending.ink},
});
