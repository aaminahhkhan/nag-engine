import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type ProjectBriefRange,type ProjectHorizon,type ProjectHorizonEntry} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ProjectHorizonPanel({range,summary,stale,onOpen,onClose,source='chat'}:{range:ProjectBriefRange;summary:ProjectHorizon|null;stale:boolean;onOpen:(id:string,type:ProjectHorizonEntry['type'],stepId?:string)=>void;onClose:()=>void;source?:'chat'|'cards'}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons),[limit,setLimit]=useState(4),[rowLimits,setRowLimits]=useState<Record<string,number>>({});
 const action=(label:string,run:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={({pressed})=>[s.button,pressed&&art.pressed]}><Text style={art.label}>{label}</Text></Pressable>;
 const period=range.period==='next30'?'Next 30 days':range.period==='nextMonth'?'Next calendar month':'Rest of this month';
 const scope=range.scope==='all-dates'?'Card dates':range.scope==='check-ins'?'Saved X check-ins':range.scope==='targets'?'Roadmap targets':range.scope==='both'?'Study & deadlines':range.scope==='study'?'Saved study':'Saved deadlines';
 const includeDeadlines=['deadlines','both','all-dates'].includes(range.scope),includeStudy=['study','both','all-dates'].includes(range.scope),includeCheckIns=['check-ins','all-dates'].includes(range.scope),includeTargets=['targets','all-dates'].includes(range.scope),showTargets=includeTargets&&(range.scope==='targets'||!!summary?.targets);
 return <View testID={source==='chat'?'chat-project-horizon':'cards-project-horizon'} style={s.panel}>
  <View style={s.hero}><Text style={s.kicker}>{source==='chat'?'X · CARD CALENDAR':'YOUR CARD CALENDAR'}</Text><Text accessibilityRole="header" style={s.heading}>{scope} · {period}</Text><Text style={s.date}>{formatProjectDate(range.start)} – {formatProjectDate(range.end)}</Text>
   <Text style={s.copy}>{includeCheckIns?'Saved card dates only, not your full schedule.':'Only dated items saved on active cards. This is not your full schedule or a claim about free time.'}</Text></View>
  {stale||!summary?<Text accessibilityLiveRegion="polite" style={s.copy}>{source==='chat'?'Your saved cards or profile changed. Ask again when they are ready.':'Your saved cards or profile changed. Reload before reviewing.'}</Text>:<>
   <View style={[s.stats,showTargets&&range.scope==='all-dates'&&s.statsGrid]}>
    {includeDeadlines&&<View style={[s.stat,s.gold,showTargets&&range.scope==='all-dates'&&s.gridStat]}><Text style={s.goldNumber}>{summary.deadlines}</Text><Text style={s.goldLabel}>{range.scope==='all-dates'?'Deadlines':'Saved deadlines'}</Text></View>}
    {includeStudy&&<View style={[s.stat,s.sky,showTargets&&range.scope==='all-dates'&&s.gridStat]}><Text style={s.skyNumber}>{summary.studySessions}</Text><Text style={s.skyLabel}>{range.scope==='all-dates'?'Study sessions':'Saved sessions'}</Text></View>}
   {includeCheckIns&&<View style={[s.stat,s.sage,showTargets&&range.scope==='all-dates'&&s.gridStat]}><Text style={s.sageNumber}>{summary.checkIns??0}</Text><Text style={s.sageLabel}>{range.scope==='all-dates'?'Check-ins':'X check-ins'}</Text></View>}
   {showTargets&&<View style={[s.stat,s.targetStat,range.scope==='all-dates'&&s.gridStat]}><Text style={s.targetNumber}>{summary.targets??0}</Text><Text style={s.targetLabel}>Roadmap targets</Text></View>}
   </View>
   {includeStudy&&(range.scope!=='all-dates'||summary.studySessions>0)&&<Text style={s.copy}>{summary.uncheckedMinutes} min in unchecked sessions · {summary.checkedSessions} marked complete</Text>}
   {includeStudy&&summary.studySessions>0&&<Text style={s.copy}>Linked and card-only study are shown separately. These are saved records, not a confirmation of time reserved or alerts.</Text>}
   {includeCheckIns&&<Text style={s.copy}>Check-ins are chosen follow-up days, not deadlines or reserved work time.</Text>}
   {showTargets&&<Text style={s.copy}>Open roadmap targets are personal goals. Their estimates are not reserved time or alarms.</Text>}
   {includeDeadlines&&summary.undatedCards>0&&<Text style={s.note}>{includeCheckIns?summary.undatedCards+' without a verified deadline; other saved dates may still appear.':summary.undatedCards+' active '+(summary.undatedCards===1?'card has':'cards have')+' no verified deadline; not placed on a date.'}</Text>}
   {!summary.days.length&&<Text style={s.copy}>No matching saved card dates in this period.</Text>}
   {summary.days.slice(0,limit).map(group=><View key={group.day} testID={'project-horizon-day-'+group.day} style={s.group}>
    <View style={s.dayBar}><Text accessibilityRole="header" style={s.day}>{formatProjectDate(group.day)}</Text><Text style={s.dayCount}>{group.entries.length} {group.entries.length===1?'item':'items'}</Text></View>
    {group.entries.slice(0,rowLimits[group.day]??4).map(entry=>{
     const isDeadline=entry.type==='deadline',isCheckIn=entry.type==='check-in',isTarget=entry.type==='target',done=entry.type==='study'&&entry.session.complete;
     const tone=isTarget?entry.target.waiting?semantic.pending:semantic.care:isDeadline?semantic.pending:isCheckIn||done?semantic.care:entry.type==='study'&&!entry.session.linkedToAgenda?semantic.muted:semantic.plan;
     const nameKey=(title:string)=>title.trim().replace(/\s+/g,' ').toLocaleLowerCase();
     // Same-name, same-kind chosen check-ins on one day still open distinct
     // exact IDs, even if neither has a next step to distinguish the rows.
     const names=isCheckIn?group.entries.filter(other=>other.type==='check-in'&&other.cardKind===entry.cardKind&&nameKey(other.cardTitle)===nameKey(entry.cardTitle)):[];
     const title=entry.cardTitle+(names.length>1?' · card '+(names.findIndex(other=>other.cardId===entry.cardId)+1):'');
     const sameTarget=entry.type==='target'?group.entries.filter(other=>other.type==='target'&&nameKey(other.cardTitle)===nameKey(entry.cardTitle)&&nameKey(other.target.stepTitle)===nameKey(entry.target.stepTitle)):[];
     const targetSuffix=entry.type==='target'&&sameTarget.length>1?' · '+(entry.target.cardDueDate?'Project deadline '+formatProjectDate(entry.target.cardDueDate):'No project deadline')+' · '+entry.target.stepKind+' · '+(entry.target.minutes===null?'No estimate':entry.target.minutes+' min')+' · '+(entry.target.waiting?'Waiting':'Ready')+(entry.target.label.includes('After project deadline')?' · After project deadline':'')+(entry.target.label.includes('Prerequisite has a later target')?' · Prerequisite has a later target':''):'';

     return <View key={JSON.stringify([entry.cardId,entry.type,entry.type==='study'?entry.session.id:entry.type==='target'?entry.target.stepId:'deadline'])} style={[s.entry,{backgroundColor:tone.surface,borderColor:tone.border}]}>
      <Text style={[s.entryKind,{color:tone.ink}]}>{isDeadline?(entry.cardKind==='exam'?'Exam deadline':'Project deadline'):isCheckIn?'X check-in · '+(entry.cardKind==='exam'?'Exam':'Project'):isTarget?'Roadmap target · '+entry.target.stepKind:done?'Study · Marked complete':'Study · Unchecked'}</Text>
      <Text style={[s.entryTitle,{color:tone.ink}]}>{isTarget?entry.target.stepTitle:title}</Text>
      {entry.type==='target'&&<><Text style={[s.entryCopy,{color:tone.ink}]}>{entry.target.cardTitle}{entry.target.cardDueDate?' · Project deadline '+formatProjectDate(entry.target.cardDueDate):''}</Text><Text style={[s.entryKind,{color:tone.ink}]}>{entry.target.waiting?'Waiting for prerequisites':'Ready'}</Text><Text style={[s.entryCopy,{color:tone.ink}]}>{entry.target.label}{entry.target.minutes===null?' · No estimate':' · Estimate '+entry.target.minutes+' min'}</Text><Text style={[s.entryCopy,{color:tone.ink}]}>Personal target · No time reserved</Text></>}
      {entry.type==='study'&&<><Text style={[s.entryCopy,{color:tone.ink}]}>{entry.session.topic}</Text><Text style={[s.entryCopy,{color:tone.ink}]}>{entry.session.minutes} min · {entry.session.clockNeedsReview?'Clock needs review · no alarm':entry.session.clock?'at '+entry.session.clock:'No clock saved'}</Text><Text style={[s.entryKind,{color:tone.ink}]}>{entry.session.linkedToAgenda?'Linked to Agenda':'In Cards only · not linked to Agenda'}</Text></>}
      {entry.type==='check-in'&&<>{!!entry.nextStep&&<Text style={[s.entryCopy,{color:tone.ink}]}>Next: {entry.nextStep}</Text>}<Text style={[s.entryCopy,{color:tone.ink}]}>No time reserved · No phone alert</Text></>}
      {entry.type==='target'?!entry.target.canOpen?<Text style={[s.entryCopy,{color:tone.ink}]}>Identical saved targets. Choose the project from Cards to review its path.</Text>:
       <Pressable accessibilityRole="button" accessibilityLabel={'Open roadmap target: '+entry.target.stepTitle+' · '+title+' · '+formatProjectDate(group.day)+targetSuffix} onPress={()=>onOpen(entry.cardId,entry.type,entry.target.stepId)} style={({pressed})=>[s.link,pressed&&art.pressed]}><Text style={s.linkText}>Open exact step →</Text></Pressable>:
       <Pressable accessibilityRole="button" accessibilityLabel={'Open '+title+' · '+(entry.type==='deadline'?'deadline':entry.type==='check-in'?entry.cardKind+' check-in':entry.session.topic)+' · '+formatProjectDate(group.day)} onPress={()=>onOpen(entry.cardId,entry.type)} style={({pressed})=>[s.link,pressed&&art.pressed]}><Text style={s.linkText}>Open card →</Text></Pressable>}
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
 stats:{flexDirection:'row',gap:8},statsGrid:{flexWrap:'wrap'},gridStat:{flexBasis:'46%',flexGrow:1},targetStat:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},targetNumber:{fontSize:24,fontWeight:'800',color:semantic.muted.ink},targetLabel:{fontSize:11,fontWeight:'700',color:semantic.muted.ink},stat:{flex:1,minWidth:0,borderRadius:8,padding:10,borderWidth:1,gap:3},gold:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},sky:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},sage:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},sageNumber:{fontSize:24,fontWeight:'800',color:semantic.care.ink},sageLabel:{fontSize:11,fontWeight:'700',color:semantic.care.ink},
 goldNumber:{fontSize:24,fontWeight:'800',color:semantic.pending.ink},goldLabel:{fontSize:11,fontWeight:'700',color:semantic.pending.ink},skyNumber:{fontSize:24,fontWeight:'800',color:semantic.plan.ink},skyLabel:{fontSize:11,fontWeight:'700',color:semantic.plan.ink},
 note:{fontSize:12,lineHeight:18,color:semantic.muted.ink,backgroundColor:semantic.muted.surface,borderRadius:6,padding:8},
 group:{gap:7},dayBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:4,paddingVertical:5,borderBottomColor:blue.paperBorder,borderBottomWidth:1},day:{fontSize:14,fontWeight:'800',color:blue.ink},dayCount:{fontSize:11,fontWeight:'700',color:semantic.muted.ink},
 entry:{borderWidth:1,borderRadius:8,padding:9,gap:3},entryKind:{fontSize:11,fontWeight:'800'},entryTitle:{fontSize:15,lineHeight:20,fontWeight:'800'},entryCopy:{fontSize:13,lineHeight:18},link:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingRight:8},linkText:{fontSize:13,fontWeight:'800',color:semantic.paperLink},button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignSelf:'flex-start'}
});
