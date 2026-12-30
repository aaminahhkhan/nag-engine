import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {SyllabusSubjectSummary} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';

const pageSize=5;
export function SubjectStudyMetrics({subject}:{subject:SyllabusSubjectSummary}){
 const s=usePaletteStyles(styles);
 return <View style={s.metrics}>
  <View style={[s.metric,s.credit]}><Text style={[s.creditInk,s.metricValue]}>{subject.studied}m</Text><Text style={s.creditInk}>credited</Text></View>
  <View style={[s.metric,s.plan]}><Text style={[s.planInk,s.metricValue]}>{subject.planned}m</Text><Text style={s.planInk}>planned</Text></View>
  <View style={[s.metric,s.pending]}><Text style={[s.pendingInk,s.metricValue]}>{subject.unplanned}m</Text><Text style={s.pendingInk}>to plan</Text></View>
 </View>;
}
/** The same actual subject grouping is used for browsing and weekly planning.
 * Page navigation only changes what is visible; the original IDs stay intact. */
export default function SyllabusSubjects({subjects,mode,selected,disabled,onChoose}:{subjects:readonly SyllabusSubjectSummary[];mode:'browse'|'plan';selected?:string|null;disabled:boolean;onChoose:(subject:SyllabusSubjectSummary)=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),[page,setPage]=useState(0);
 const pages=Math.max(1,Math.ceil(subjects.length/pageSize)),at=Math.min(page,pages-1);
 return <View style={s.list} testID={'syllabus-subjects-'+mode}>
  {subjects.slice(at*pageSize,(at+1)*pageSize).map(subject=>{
   const checked=selected===subject.key;
   const label=(mode==='browse'?'Open subject: ':'Plan subject: ')+subject.label;
   return <Pressable key={subject.key} accessibilityRole={mode==='browse'?'button':'radio'} accessibilityLabel={label} accessibilityHint={subject.reviewed+' of '+subject.chapters.length+' reviewed, '+subject.due+' recall due'} accessibilityState={{disabled,...(mode==='plan'?{checked}:{})}} disabled={disabled} onPress={()=>onChoose(subject)} style={({pressed})=>[s.row,checked&&s.selected,disabled&&s.disabled,pressed&&buttons.pressed]}>
     <View style={s.top}><QuestArtBadge id="cards" tone={semantic.plan} compact/><View style={s.grow}><Text style={s.name}>{subject.label}</Text><Text style={s.copy}>{subject.reviewed}/{subject.chapters.length} reviewed · {subject.due} recall due</Text></View><Text style={s.arrow}>{mode==='browse'?'›':checked?'✓':'○'}</Text></View>
     <View accessible={false} style={s.track}><View style={[s.fill,{width:subject.chapters.length?100*subject.reviewed/subject.chapters.length+'%':'0%'}]}/></View>
     <SubjectStudyMetrics subject={subject}/>
     {subject.missed>0&&<Text style={s.missed}>{subject.missed} min in past unchecked study</Text>}
   </Pressable>;
  })}
  {pages>1&&<View style={s.pager}>
   <Pressable accessibilityRole="button" accessibilityLabel="Previous subjects" disabled={disabled||at===0} onPress={()=>setPage(at-1)} style={[s.pageButton,(disabled||at===0)&&s.disabled]}><Text style={buttons.label}>‹ Previous</Text></Pressable>
   <Text style={s.copy}>Page {at+1}/{pages}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Next subjects" disabled={disabled||at+1>=pages} onPress={()=>setPage(at+1)} style={[s.pageButton,(disabled||at+1>=pages)&&s.disabled]}><Text style={buttons.label}>Next ›</Text></Pressable>
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 list:{gap:8},row:{minHeight:80,padding:9,gap:7,borderWidth:1,borderColor:semantic.plan.border,borderRadius:9,backgroundColor:blue.paper},selected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderWidth:2},
 top:{flexDirection:'row',alignItems:'center',gap:7},grow:{flex:1,minWidth:0,gap:3},name:{fontSize:16,lineHeight:21,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:12,lineHeight:17,color:blue.ink},arrow:{fontSize:23,fontWeight:'800',color:semantic.plan.ink},track:{height:6,borderRadius:4,overflow:'hidden',backgroundColor:blue.paperBorder},fill:{height:6,backgroundColor:semantic.care.ink,borderRadius:4},
 metrics:{flexDirection:'row',gap:5},metric:{flex:1,minWidth:0,padding:5,gap:1,borderRadius:6,borderWidth:1},metricValue:{fontSize:14,lineHeight:19,fontWeight:'800'},
 credit:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},creditInk:{fontSize:11,color:semantic.care.ink},plan:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},planInk:{fontSize:11,color:semantic.plan.ink},pending:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},pendingInk:{fontSize:11,color:semantic.pending.ink},missed:{color:semantic.pending.ink,fontSize:12,lineHeight:17},pager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},pageButton:{...art.tile,minHeight:44,paddingHorizontal:8,justifyContent:'center'},disabled:{opacity:.55}
});
