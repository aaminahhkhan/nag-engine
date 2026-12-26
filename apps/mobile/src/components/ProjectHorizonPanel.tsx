import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type ProjectBriefRange,type ProjectHorizon} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ProjectHorizonPanel({range,summary,stale,onOpen,onClose,source='chat'}:{range:ProjectBriefRange;summary:ProjectHorizon|null;stale:boolean;onOpen:(id:string)=>void;onClose:()=>void;source?:'chat'|'cards'}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons),[limit,setLimit]=useState(4),[rowLimits,setRowLimits]=useState<Record<string,number>>({});
 const action=(label:string,run:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={({pressed})=>[s.button,pressed&&art.pressed]}><Text style={art.label}>{label}</Text></Pressable>;
 const period=range.period==='next30'?'Next 30 days':range.period==='nextMonth'?'Next calendar month':'Rest of this month';
 const scope=range.scope==='both'?'Study & deadlines':range.scope==='study'?'Saved study':'Saved deadlines';
 return <View testID={source==='chat'?'chat-project-horizon':'cards-project-horizon'} style={s.panel}>
  <View style={s.hero}><Text style={s.kicker}>{source==='chat'?'X · CARD CALENDAR':'YOUR CARD CALENDAR'}</Text><Text accessibilityRole="header" style={s.heading}>{scope} · {period}</Text><Text style={s.date}>{formatProjectDate(range.start)} – {formatProjectDate(range.end)}</Text>
   <Text style={s.copy}>Only dated items saved on active cards. This is not your full schedule or a claim about free time.</Text></View>
  {stale||!summary?<Text accessibilityLiveRegion="polite" style={s.copy}>{source==='chat'?'Your saved cards or profile changed. Ask again when they are ready.':'Your saved cards or profile changed. Reload before reviewing.'}</Text>:<>
   <View style={s.stats}>
    {range.scope!=='study'&&<View style={[s.stat,s.gold]}><Text style={s.goldNumber}>{summary.deadlines}</Text><Text style={s.goldLabel}>Saved deadlines</Text></View>}
    {range.scope!=='deadlines'&&<View style={[s.stat,s.sky]}><Text style={s.skyNumber}>{summary.studySessions}</Text><Text style={s.skyLabel}>Saved sessions</Text></View>}
   </View>
   {range.scope!=='deadlines'&&<Text style={s.copy}>{summary.uncheckedMinutes} min in unchecked sessions · {summary.checkedSessions} marked complete</Text>}
   {range.scope!=='study'&&summary.undatedCards>0&&<Text style={s.note}>{summary.undatedCards} active {summary.undatedCards===1?'card has':'cards have'} no verified deadline; not placed on a date.</Text>}
   {!summary.days.length&&<Text style={s.copy}>No matching saved card dates in this period.</Text>}
   {summary.days.slice(0,limit).map(group=><View key={group.day} testID={'project-horizon-day-'+group.day} style={s.group}>
    <View style={s.dayBar}><Text accessibilityRole="header" style={s.day}>{formatProjectDate(group.day)}</Text><Text style={s.dayCount}>{group.entries.length} {group.entries.length===1?'item':'items'}</Text></View>
    {group.entries.slice(0,rowLimits[group.day]??4).map(entry=>{
     const isDeadline=entry.type==='deadline',done=entry.type==='study'&&entry.session.complete;
     const tone=isDeadline?semantic.pending:done?semantic.care:semantic.plan;
     return <View key={JSON.stringify([entry.cardId,entry.type,entry.type==='study'?entry.session.id:'deadline'])} style={[s.entry,{backgroundColor:tone.surface,borderColor:tone.border}]}>
      <Text style={[s.entryKind,{color:tone.ink}]}>{isDeadline?(entry.cardKind==='exam'?'Exam deadline':'Project deadline'):done?'Study · Marked complete':'Study · Unchecked'}</Text>
      <Text style={[s.entryTitle,{color:tone.ink}]}>{entry.cardTitle}</Text>
      {entry.type==='study'&&<><Text style={[s.entryCopy,{color:tone.ink}]}>{entry.session.topic}</Text><Text style={[s.entryCopy,{color:tone.ink}]}>{entry.session.minutes} min · {entry.session.clockNeedsReview?'Clock needs review · no alarm':entry.session.clock?'at '+entry.session.clock:'No clock saved'}</Text></>}
      <Pressable accessibilityRole="button" accessibilityLabel={'Open '+entry.cardTitle+' · '+(isDeadline?'deadline':entry.session.topic)+' · '+formatProjectDate(group.day)} onPress={()=>onOpen(entry.cardId)} style={({pressed})=>[s.link,pressed&&art.pressed]}><Text style={s.linkText}>Open card →</Text></Pressable>
     </View>;
    })}
    {group.entries.length>(rowLimits[group.day]??4)&&action('Show more entries on '+formatProjectDate(group.day),()=>setRowLimits(v=>({...v,[group.day]:(v[group.day]??4)+4})))}
   </View>)}
   {summary.days.length>limit&&action('Show more dates',()=>setLimit(n=>n+4))}
  </>}
  {action('Close card calendar',onClose)}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:10},
 hero:{gap:5,padding:10,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8},kicker:{fontSize:10,fontWeight:'800',letterSpacing:1,color:semantic.plan.ink},heading:{fontSize:17,lineHeight:22,fontWeight:'800',color:blue.ink},date:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 stats:{flexDirection:'row',gap:8},stat:{flex:1,minWidth:0,borderRadius:8,padding:10,borderWidth:1,gap:3},gold:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},sky:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},
 goldNumber:{fontSize:24,fontWeight:'800',color:semantic.pending.ink},goldLabel:{fontSize:11,fontWeight:'700',color:semantic.pending.ink},skyNumber:{fontSize:24,fontWeight:'800',color:semantic.plan.ink},skyLabel:{fontSize:11,fontWeight:'700',color:semantic.plan.ink},
 note:{fontSize:12,lineHeight:18,color:semantic.muted.ink,backgroundColor:semantic.muted.surface,borderRadius:6,padding:8},
 group:{gap:7},dayBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:4,paddingVertical:5,borderBottomColor:blue.paperBorder,borderBottomWidth:1},day:{fontSize:14,fontWeight:'800',color:blue.ink},dayCount:{fontSize:11,fontWeight:'700',color:semantic.muted.ink},
 entry:{borderWidth:1,borderRadius:8,padding:9,gap:3},entryKind:{fontSize:11,fontWeight:'800'},entryTitle:{fontSize:15,lineHeight:20,fontWeight:'800'},entryCopy:{fontSize:13,lineHeight:18},link:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingRight:8},linkText:{fontSize:13,fontWeight:'800',color:semantic.paperLink},button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignSelf:'flex-start'}
});
