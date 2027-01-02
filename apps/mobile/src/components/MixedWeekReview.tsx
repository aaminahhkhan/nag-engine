import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type MixedDayPreview} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import MixedDayReview from './MixedDayReview';

type Props={plans:readonly MixedDayPreview[];zone:string;busy:boolean;ready:boolean;saved:boolean};
export default function MixedWeekReview({plans,zone,busy,ready,saved}:Props){
 const s=usePaletteStyles(base),a=usePaletteStyles(art);
 const [expanded,setExpanded]=useState<string|null>(null);
 return <View testID="mixed-week-review" style={s.root}>
  <View style={s.hero}>
   <Text style={s.kicker}>YOUR FREE HOURS</Text>
   <Text accessibilityRole="header" style={s.title}>{saved?'Planning windows kept':'Your next '+plans.length+' chosen days'}</Text>
   <Text style={s.copy}>{saved?'Only these hours and your rest are saved on this device. Open Agenda to review an individual day.':'Each date has its own tasks, study and saved commitments. These are proposals, not a schedule. You can keep your original hours, or change them before saving anything.'}</Text>
   <Text style={s.meta}>{plans[0]?.priority==='study'?'Study first':'Tasks first'} · {zone}</Text>
  </View>
  {plans.map(plan=>{
   const p=plan.task.plan,open=expanded===p.day&&!saved;
   return <View key={p.day} style={s.card} testID={'mixed-week-day-'+p.day}>
    <Pressable accessibilityRole="button" accessibilityLabel={'View mixed day '+formatProjectDate(p.day)} accessibilityState={{expanded:open,disabled:busy||saved}} aria-expanded={open} disabled={busy||saved}
     onPress={()=>setExpanded(open?null:p.day)} style={({pressed})=>[s.row,pressed&&a.pressed]}>
     <View style={s.main}><Text style={s.heading}>{formatProjectDate(p.day)}</Text><Text style={s.copy}>{p.start}–{p.end} · {p.rest} min rest</Text></View>
     <Text accessible={false} style={s.arrow}>{saved?'✓':open?'−':'+'}</Text>
    </Pressable>
    {!saved&&<View style={s.metrics}>
      <View style={s.task}><Text style={s.taskText}>{p.rows.length} task {p.rows.length===1?'time':'times'}</Text></View>
      <View style={s.study}><Text style={s.studyText}>{plan.study.length} study {plan.study.length===1?'block':'blocks'}</Text></View>
    </View>}
    {!saved&&<Text style={s.copy}>{plan.task.notScheduled+plan.studyLeft} work items left unchanged · {plan.fixed.length} saved commitments{plan.task.needsDetails.length?' · needs details':''}</Text>}
    {open&&<MixedDayReview plan={plan} zone={zone} selected={[]} onToggle={()=>{}} busy={busy} ready={ready} readOnly/>}
   </View>;
  })}
  {!ready&&!saved&&<Text accessibilityRole="alert" style={s.warning}>Your saved planning data changed. Review your dates again before keeping them.</Text>}
 </View>;
}
const base=StyleSheet.create({
 root:{gap:9},hero:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:12,padding:12,gap:6},
 kicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:1},title:{fontSize:21,lineHeight:26,fontWeight:'800',color:blue.ink},copy:{color:blue.secondary,fontSize:13,lineHeight:18},meta:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:11,padding:10,gap:5},row:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8},main:{flex:1,minWidth:0,gap:3},heading:{fontSize:16,lineHeight:21,fontWeight:'800',color:blue.ink},arrow:{fontSize:23,fontWeight:'700',color:blue.secondary},
 metrics:{flexDirection:'row',gap:6},task:{flex:1,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:7,padding:7},study:{flex:1,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:7,padding:7},taskText:{fontSize:13,fontWeight:'800',color:semantic.pending.ink},studyText:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},warning:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink,padding:10,borderRadius:8,fontSize:13,lineHeight:18}
});
