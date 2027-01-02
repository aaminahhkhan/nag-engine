import {Pressable,StyleSheet,Text,View} from 'react-native';
import {agendaTaskDisplayLabels,formatProjectDate,taskMissingPlanDetails,taskSpotlightSelection,taskSpotlightTimeLabel,type HomeTaskItem,type TaskSpotlightSeed} from '@foundation/core';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

const PREVIEW_LIMIT=4;
/** Read-only spotlight of the same rows shown in today's Agenda. Keep the
 * complete list and all real task controls in the canonical Agenda screen. */
export default function TaskSpotlightPanel({seed,rows,allRows,onOpen,onClose,checking=false}:{seed:TaskSpotlightSeed;rows:HomeTaskItem[]|null;allRows:readonly HomeTaskItem[];onOpen:()=>void;onClose:()=>void;checking?:boolean}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const pick=taskSpotlightSelection(seed.kind);
 const tone=seed.kind==='done'?meaning.done:seed.kind==='skipped'?meaning.muted:seed.kind==='important'?meaning.pending:seed.kind==='needs-details'?meaning.deadline:seed.kind==='light'?meaning.care:meaning.plan;
 const preview=rows?.slice(0,PREVIEW_LIMIT)??[];
 const labels=rows===null?new Map<string,string>():agendaTaskDisplayLabels(allRows);
 return <View testID="chat-task-spotlight" style={styles.panel}>
  <View style={[styles.header,{backgroundColor:tone.surface,borderColor:tone.border}]}>
   <Text style={[styles.kicker,{color:tone.ink}]}>TODAY · {formatProjectDate(seed.day)}</Text>
   <Text accessibilityRole="header" style={[styles.heading,{color:tone.ink}]}>{pick.heading}</Text>
   <Text style={[styles.copy,{color:tone.ink}]}>{pick.description}</Text>
  </View>
  {rows===null?<Text accessibilityLiveRegion="polite" style={styles.copy}>Your saved Agenda is unavailable or changing. Ask again when it is ready.</Text>:
   <Text accessibilityLiveRegion="polite" style={styles.count}>{rows.length} matching task{rows.length===1?'':'s'}</Text>}
  {/* The canonical route is the one primary action. Keep it beside the
      result count, above a preview that may exceed a narrow phone's feed. */}
  <Pressable accessibilityRole="button" disabled={rows===null||checking} accessibilityState={{disabled:rows===null||checking,busy:checking}} onPress={onOpen} style={({pressed})=>[styles.open,art.primary,(rows===null||checking)&&styles.disabled,pressed&&art.pressed]}>
   <Text style={styles.buttonText}>{checking?'Checking saved tasks…':'Open these in Agenda'}</Text>
  </Pressable>
  {rows!==null&&<>
   {preview.map(task=>{
    const label=labels.get(task.id)??task.title;
    const details=taskMissingPlanDetails(task);
    const clock=taskSpotlightTimeLabel(task);
    const estimate=details.duration?'No estimate':task.duration_min+' min';
    return <View key={task.id} testID="chat-task-spotlight-row" style={[styles.row,{borderLeftColor:tone.border}]}>
     <Text style={styles.title}>{label}</Text>
     <Text style={styles.meta}>{clock} · {estimate}</Text>
    </View>;
   })}
   {!rows.length&&<Text style={styles.copy}>No matching saved tasks today. Your other commitments are not included here.</Text>}
   {rows.length>PREVIEW_LIMIT&&<Text style={styles.copy}>{rows.length-PREVIEW_LIMIT} more in Agenda.</Text>}
  </>}
  <Pressable accessibilityRole="button" accessibilityLabel="Close task spotlight" onPress={onClose} style={({pressed})=>[styles.close,pressed&&art.pressed]}>
   <Text style={styles.buttonText}>Close</Text>
  </Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:8},
 header:{borderWidth:1,borderRadius:7,padding:10,gap:3},
 kicker:{fontSize:11,fontWeight:'800',letterSpacing:.5},heading:{fontSize:19,fontWeight:'800',lineHeight:24},
 count:{fontSize:14,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},
 row:{borderLeftColor:meaning.plan.border,borderLeftWidth:3,backgroundColor:'#f8f1df',paddingVertical:7,paddingHorizontal:9,borderRadius:5,gap:3},
 title:{color:blue.ink,fontWeight:'700',fontSize:14,lineHeight:19},
 meta:{color:blue.ink,fontSize:12,lineHeight:17},
 open:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},
 close:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},
 buttonText:{...buttons.label,textAlign:'center'},disabled:{opacity:.55},
});
