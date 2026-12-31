import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {HomeTaskItem,ChatTaskStatusRequest} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

const statusLabel=(status:HomeTaskItem['status']|'pending'|'done')=>status==='done'?'Done':status==='pending'?'Pending':'Skipped';
export type TaskStatusBatchEntry={request:ChatTaskStatusRequest;choices:HomeTaskItem[]};
export function ChatTaskStatusBatchReview({entries,confirmed,blocked,checking,day,page,onPage,onOpen,onClose}:{
 entries:TaskStatusBatchEntry[];confirmed:{index:number;id:string}[];blocked:boolean;checking:boolean;day:string;page:number;
 onPage:(page:number)=>void;onOpen:(index:number)=>void;onClose:()=>void;
}){
 const styles=usePaletteStyles(base),pageSize=3,last=Math.ceil(entries.length/pageSize)-1,shown=entries.slice(page*pageSize,(page+1)*pageSize);
 return <View style={styles.panel} testID="chat-task-status-batch">
   <View style={styles.hero}><Text style={styles.kicker}>AGENDA · TODAY · {day}</Text>
    <Text accessibilityRole="header" style={styles.heading}>Review your task updates</Text>
    <Text style={styles.heroCopy}>Choose one saved task to review. Nothing changes without its own confirmation.</Text>
    <Text style={styles.details}>{confirmed.length} of {entries.length} individually confirmed</Text>
   </View>
   {shown.map(({request,choices},offset)=>{
    const index=page*pageSize+offset,receipt=confirmed.find(row=>row.index===index),done=!!receipt,confirmedChoice=receipt?choices.findIndex(row=>row.id===receipt.id):-1,already=choices.length>0&&choices.every(row=>row.status===request.desired),actionable=!done&&!already&&choices.length>0,available=actionable&&!blocked&&!checking;
    const label=done?(choices.length>1&&confirmedChoice>=0?'Change confirmed · entry '+(confirmedChoice+1):'Change confirmed'):!choices.length?'No matching open entry today':already?'Already '+statusLabel(request.desired).toLowerCase():choices.length>1?choices.length+' matching entries · choose one':'Agenda showed '+statusLabel(choices[0].status).toLowerCase();
    const content=<><View style={styles.choiceCopy}><Text style={styles.title}>{request.title}</Text>
     <Text style={styles.details}>Requested · {statusLabel(request.desired)}</Text>
     <View style={[styles.statusPill,done||already?styles.done:styles.pending]}><Text style={[styles.statusText,done||already?styles.doneText:styles.pendingText]}>{label}</Text></View>
     {done&&choices.length>1&&confirmedChoice>=0&&<Text style={styles.details}>Effort {choices[confirmedChoice].effort}{choices[confirmedChoice].schedule_time?' · '+choices[confirmedChoice].schedule_time!.slice(0,5):''}{choices[confirmedChoice].duration_min?' · '+choices[confirmedChoice].duration_min+' min':''}</Text>}</View>
     {actionable&&<Text style={[styles.batchArrow,!available&&styles.details]}>Review ›</Text>}</>;
    return actionable?<Pressable key={index} accessibilityRole="button" accessibilityLabel={'Review '+request.title} disabled={!available} accessibilityState={{disabled:!available}} style={[styles.choice,styles.batchRow,!available&&styles.unavailable]} onPress={()=>onOpen(index)}>{content}</Pressable>:
     <View key={index} style={[styles.choice,styles.batchRow,styles.unavailable]}>{content}</View>;
   })}
   {last>0&&<View style={styles.batchPager}>
    <Pressable accessibilityRole="button" accessibilityLabel="Previous task updates" disabled={page===0||checking} accessibilityState={{disabled:page===0||checking}} style={[styles.batchPageButton,styles.secondary,(page===0||checking)&&styles.disabled]} onPress={()=>onPage(page-1)}><Text style={styles.secondaryLabel}>‹</Text></Pressable>
    <Text style={styles.details}>{page*pageSize+1}–{Math.min(entries.length,(page+1)*pageSize)} of {entries.length}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Next task updates" disabled={page===last||checking} accessibilityState={{disabled:page===last||checking}} style={[styles.batchPageButton,styles.secondary,(page===last||checking)&&styles.disabled]} onPress={()=>onPage(page+1)}><Text style={styles.secondaryLabel}>›</Text></Pressable>
   </View>}
   {checking&&<Text accessibilityLiveRegion="polite" style={styles.details}>Checking the last change in Agenda…</Text>}
   {blocked&&<Text accessibilityLiveRegion="polite" style={styles.warning}>Your Agenda or calendar changed. Close this review and ask again.</Text>}
   <Pressable accessibilityRole="button" disabled={checking} accessibilityState={{disabled:checking}} onPress={onClose} style={[styles.action,styles.secondary,checking&&styles.disabled]}><Text style={styles.secondaryLabel}>Close task updates</Text></Pressable>
 </View>;
}
export default function ChatTaskStatusReview({choices,selected,desired,disabled,blockedReason,today,onSelect,onConfirm,onClose}:{
 choices:HomeTaskItem[];selected:string|null;desired:'done'|'pending';disabled:boolean;blockedReason:string|null;today:string;
 onSelect:(id:string)=>void;onConfirm:()=>void;onClose:()=>void;
}){
 const art=usePaletteStyles(buttonArt),styles=usePaletteStyles(base);
 const choice=choices.find(item=>item.id===selected);
 const canConfirm=!disabled&&!blockedReason&&!!choice&&choice.status!==desired;
 return <View style={styles.panel} testID="chat-task-status-review">
   <View style={styles.hero}>
     <Text style={styles.kicker}>AGENDA · TODAY · {today}</Text>
     <Text accessibilityRole="header" style={styles.heading}>{desired==='done'?'Review task completion':'Review undo completion'}</Text>
     <Text style={styles.heroCopy}>{choices.length>1?'Choose the exact task first.':'Check the task below.'} Nothing changes until you confirm.</Text>
   </View>
   {choices.length>1&&<Text style={styles.section}>Matching tasks · {choices.length}</Text>}
   {choices.map((item,index)=>{
     const checked=selected===item.id,unavailable=disabled||!!blockedReason||item.status===desired;
     return <Pressable key={item.id} accessibilityRole="radio"
       accessibilityLabel={'Task choice '+(index+1)+': '+item.title} accessibilityState={{checked,disabled:unavailable}} aria-checked={checked}
       disabled={unavailable} onPress={()=>onSelect(item.id)} style={[styles.choice,checked&&styles.selected,item.status===desired&&styles.unavailable]}>
       <View style={[styles.radio,checked&&styles.radioSelected]}>{checked&&<View style={styles.radioDot}/>}</View>
       <View style={styles.choiceCopy}>
         <Text style={styles.title}>{choices.length>1?index+1+'. ':''}{item.title}</Text>
         <Text style={styles.details}>{item.kind==='routine'?'Habit':'One-off'} · Effort {item.effort}{item.schedule_time?' · '+item.schedule_time.slice(0,5):''}{item.duration_min?' · '+item.duration_min+' min':''}</Text>
         <View style={[styles.statusPill,item.status==='done'?styles.done:styles.pending]}><Text style={[styles.statusText,item.status==='done'?styles.doneText:styles.pendingText]}>{statusLabel(item.status)}{item.status===desired?' · already '+statusLabel(desired).toLowerCase():''}</Text></View>
       </View>
     </Pressable>;
   })}
   {choice&&!blockedReason&&choice.status!==desired&&<View testID="chat-task-status-change" style={styles.preview}>
     <Text style={styles.section}>What will change</Text>
     <Text style={styles.details}>{choice.title}</Text>
     <View style={styles.transition}>
       <View style={[styles.transitionCell,choice.status==='done'?styles.done:styles.pending]}><Text style={[styles.statusText,choice.status==='done'?styles.doneText:styles.pendingText]}>Now · {statusLabel(choice.status)}</Text></View>
       <Text style={styles.arrow}>→</Text>
       <View style={[styles.transitionCell,desired==='done'?styles.done:styles.pending]}><Text style={[styles.statusText,desired==='done'?styles.doneText:styles.pendingText]}>After · {statusLabel(desired)}</Text></View>
     </View>
     <Text style={styles.details}>{desired==='done'?'Agenda will mark only this task done.':'Only this task returns to pending.'}</Text>
   </View>}
   {!choice&&!blockedReason&&<Text style={styles.details}>Choose one task to see the change.</Text>}
   {!!blockedReason&&<Text accessibilityLiveRegion="polite" style={styles.warning}>{blockedReason}</Text>}
   <Pressable accessibilityRole="button" accessibilityState={{disabled:!canConfirm}} disabled={!canConfirm}
     style={({pressed})=>[styles.action,canConfirm?art.primary:styles.disabled,pressed&&canConfirm&&art.pressed]} onPress={onConfirm}>
     <Text style={canConfirm?art.label:styles.disabledLabel}>{disabled?'Checking…':desired==='done'?'Confirm completion':'Confirm undo'}</Text>
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled}
     style={({pressed})=>[styles.action,styles.secondary,disabled&&styles.disabled,pressed&&art.pressed]} onPress={onClose}>
     <Text style={disabled?styles.disabledLabel:styles.secondaryLabel}>Keep unchanged</Text>
   </Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{padding:12,gap:9,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 hero:{padding:10,gap:4,borderRadius:9,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
 kicker:{fontSize:10,fontWeight:'800',letterSpacing:.5,color:semantic.plan.ink},
 heading:{fontSize:17,lineHeight:22,fontWeight:'800',color:semantic.plan.ink},
 heroCopy:{fontSize:12,lineHeight:17,color:semantic.plan.ink},
 section:{fontSize:13,fontWeight:'800',color:blue.ink},
 choice:{minHeight:68,padding:9,gap:9,flexDirection:'row',alignItems:'flex-start',borderRadius:9,borderWidth:1,borderColor:semantic.muted.border,backgroundColor:semantic.muted.surface},
 batchRow:{alignItems:"center",minHeight:66},batchArrow:{color:semantic.plan.ink,fontSize:12,fontWeight:"800"},batchPager:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},batchPageButton:{width:48,minHeight:44,alignItems:"center",justifyContent:"center",borderRadius:6},
 selected:{borderColor:semantic.care.border,backgroundColor:semantic.care.surface},
 unavailable:{borderColor:blue.paperBorder,backgroundColor:blue.paper},
 radio:{marginTop:3,width:20,height:20,borderRadius:10,borderWidth:2,borderColor:semantic.muted.ink,alignItems:'center',justifyContent:'center'},
 radioSelected:{borderColor:semantic.care.ink},radioDot:{width:10,height:10,borderRadius:5,backgroundColor:semantic.care.ink},
 choiceCopy:{flex:1,minWidth:0,gap:4},title:{color:blue.ink,fontSize:14,lineHeight:19,fontWeight:'800'},details:{color:blue.secondary,fontSize:12,lineHeight:17},
 statusPill:{alignSelf:'flex-start',borderWidth:1,borderRadius:5,paddingHorizontal:6,paddingVertical:3},statusText:{fontSize:11,lineHeight:16,fontWeight:'800'},
 done:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},doneText:{color:semantic.done.ink},
 pending:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},pendingText:{color:semantic.pending.ink},
 preview:{padding:9,gap:5,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:blue.paper},
 transition:{flexDirection:'row',alignItems:'center',gap:5},transitionCell:{flex:1,padding:6,borderRadius:5,borderWidth:1},arrow:{color:blue.secondary,fontWeight:'800'},
 warning:{padding:9,borderRadius:7,backgroundColor:semantic.deadline.surface,color:semantic.deadline.ink,fontSize:12,lineHeight:18},
 action:{minHeight:48,padding:9,borderRadius:6,alignItems:'center',justifyContent:'center'},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1},disabledLabel:{fontWeight:'700',color:semantic.muted.ink},
 secondary:{borderColor:blue.paperBorder,borderWidth:1,backgroundColor:blue.paper},secondaryLabel:{fontWeight:'700',color:blue.ink},
});
