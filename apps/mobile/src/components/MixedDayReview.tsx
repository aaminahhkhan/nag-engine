import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type MixedDayPreview} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type ReviewProps={plan:MixedDayPreview;zone:string;selected:string[];onToggle:(id:string)=>void;busy:boolean;ready:boolean;readOnly?:boolean;};
const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s');
export default function MixedDayReview({plan,zone,selected,onToggle,busy,ready,readOnly=false}:ReviewProps){
 const s=usePaletteStyles(base),taskFirst=plan.priority==='tasks';
 const clock=(t:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t));
 const range=(a:string,z:string)=>clock(a)+' – '+clock(z);
 const taskCount=plan.task.plan.rows.length,studyCount=plan.study.length;
 return <View style={s.panel} testID="mixed-day-review">
  <View style={s.hero}><Text style={s.kicker}>TASKS + STUDY</Text><Text accessibilityRole="header" style={s.heading}>{formatProjectDate(plan.task.plan.day)}</Text><Text style={s.copy}>{plan.task.plan.start} – {plan.task.plan.end} · {zone}</Text><Text style={s.summary}>{taskFirst?'Tasks first':'Study first'} · {plural(taskCount,'task')} · {plural(studyCount,'study block')}</Text><Text style={s.copy}>{readOnly?"Preview only. Reopen this date to confirm actual times.":"No new times saved yet. Review and save one type at a time."}</Text></View>
  {plan.rows.map(row=>{
   const selectable=!readOnly&&taskFirst&&row.kind==='task',on=selected.includes(row.id);
   const tone=row.kind==='rest'?s.rest:row.kind==='study'?s.study:row.kind==='task'?s.task:s.fixed;
   const ink=row.kind==='rest'?s.restInk:row.kind==='study'?s.studyInk:row.kind==='task'?s.taskInk:s.fixedInk;
   const label=row.kind==='rest'?'REST':row.kind==='fixed'?'SAVED · FIXED':row.kind==='study'?'SUGGESTED STUDY':'SUGGESTED TASK';
   const content=<><View style={s.rowHead}><Text style={[s.tag,ink]}>{label}</Text><Text style={s.time}>{range(row.startAt,row.endAt)}</Text></View><Text style={s.title}>{selectable?(on?'✓ ':'○ '):''}{row.title}</Text>{row.detail&&<Text style={s.copy}>{row.detail}</Text>}</>;
   return selectable?<Pressable key={row.kind+row.id} accessibilityRole="checkbox" accessibilityLabel={'Select suggested time for '+row.title+' · '+range(row.startAt,row.endAt)+' · '+Math.round((Date.parse(row.endAt)-Date.parse(row.startAt))/60000)+' min'} accessibilityState={{checked:on,disabled:busy}} aria-checked={on} disabled={busy} onPress={()=>onToggle(row.id)} style={[s.row,on?s.taskSelected:s.fixed,{borderWidth:2}]}>{content}</Pressable>:<View key={row.kind+row.id} style={[s.row,tone]}>{content}</View>;
  })}
  {!taskCount&&!studyCount&&<Text style={s.copy}>No estimated work fits this window. You can leave it free.</Text>}
  <View style={s.summaryBox}><Text style={s.summary}>{plural(plan.task.notScheduled,'other task')} · {plural(plan.studyLeft,'other study block')} left unchanged</Text>{!!plan.task.needsDetails.length&&<Text style={s.copy}>Some tasks need a time or duration. They are not guessed.</Text>}{!!plan.task.overlaps.length&&<Text style={s.copy}>Some saved commitments overlap. New suggestions avoid them.</Text>}<Text style={s.copy}>{taskFirst?'Study suggestions assume the displayed task times. Study will be recalculated from your actual saved tasks.':'Task suggestions assume the displayed study blocks. Tasks will be recalculated after you review and save study.'}</Text></View>
  {!ready&&<Text accessibilityLiveRegion="polite" style={s.copy}>Planning data changed. Refresh and review again.</Text>}
 </View>;
}

/** The one consequential next step stays visible on short phone screens. */
export function MixedDayReviewActions({plan,selected,busy,ready,onSaveTasks,onStudy,onEdit,onCancel}:Omit<ReviewProps,'zone'|'onToggle'>&{onSaveTasks:()=>void;onStudy:()=>void;onEdit:()=>void;onCancel:()=>void;}){
 const s=usePaletteStyles(base),b=usePaletteStyles(art),taskFirst=plan.priority==='tasks';
 const button=(label:string,onPress:()=>void,primary=false,disabled=false,half=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:busy||disabled}} disabled={busy||disabled} onPress={onPress} style={({pressed})=>[s.action,primary?b.primary:b.tile,half&&s.half,(busy||disabled)&&s.disabled,pressed&&b.pressed]}><Text style={[b.label,s.actionText]}>{label}</Text></Pressable>;
 return <View style={s.footer} testID="mixed-day-actions">
  {taskFirst&&selected.length>0?button('Save '+plural(selected.length,'selected task time'),onSaveTasks,true,!ready):plan.study.length>0?button('Review study times first',onStudy,true,!ready):!taskFirst&&plan.task.plan.rows.length>0?button('Review only tasks',onEdit,true):null}
  <View style={s.tools}>{button('Edit availability',onEdit,false,false,true)}{button('Keep time free',onCancel,false,false,true)}</View>
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:10,gap:9},
 hero:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9,padding:11,gap:5},
 kicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:1},heading:{color:blue.ink,fontSize:20,lineHeight:25,fontWeight:'800'},
 summary:{color:blue.ink,fontSize:15,lineHeight:20,fontWeight:'800'},copy:{color:blue.secondary,fontSize:13,lineHeight:18},
 row:{padding:10,gap:4,borderRadius:8,borderWidth:1,minHeight:52},rowHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6,flexWrap:'wrap'},
 tag:{fontSize:11,fontWeight:'800',letterSpacing:.4},time:{color:blue.ink,fontSize:13,fontWeight:'700'},title:{color:blue.ink,fontSize:15,lineHeight:20,fontWeight:'800'},
 summaryBox:{gap:5,padding:9,borderRadius:8,backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1},
 action:{minHeight:44,paddingHorizontal:10,paddingVertical:7,justifyContent:'center',alignItems:'center',flexShrink:1},
 actionText:{textAlign:'center'},rest:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},restInk:{color:semantic.care.ink},study:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},studyInk:{color:semantic.plan.ink},task:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},taskInk:{color:semantic.pending.ink},taskSelected:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.ink},fixed:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},fixedInk:{color:semantic.muted.ink},footer:{backgroundColor:blue.night,borderTopWidth:1,borderTopColor:blue.tileBorder,padding:10,gap:7},tools:{flexDirection:'row',gap:8},half:{flex:1,minWidth:0},disabled:{opacity:.55}
});
