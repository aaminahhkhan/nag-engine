import {usePaletteStyles} from '../theme/PlayerPalette';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {HomeTaskItem} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
export default function ChatTaskStatusReview({choices,selected,desired,disabled,blockedReason,today,onSelect,onConfirm,onClose}:{
 choices:HomeTaskItem[];selected:string|null;desired:'done'|'pending';disabled:boolean;blockedReason:string|null;today:string;
 onSelect:(id:string)=>void;onConfirm:()=>void;onClose:()=>void;
}){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

 const choice=choices.find(item=>item.id===selected);
 return <View style={styles.panel} testID="chat-task-status-review">
   <Text accessibilityRole="header" style={styles.heading}>{desired==='done'?'Review task completion':'Review undo completion'}</Text>
   <Text style={styles.text}>Today · {today}. {choices.length>1?'Choose the exact task first.':'Confirm the exact task below.'} Nothing changes until you confirm.</Text>
   {choices.map((item,index)=><Pressable key={item.id} accessibilityRole="radio"
     accessibilityLabel={'Task choice '+(index+1)+': '+item.title} accessibilityState={{checked:selected===item.id,disabled:disabled||item.status===desired}} aria-checked={selected===item.id}
     disabled={disabled||item.status===desired} onPress={()=>onSelect(item.id)} style={[styles.button,selected===item.id?art.selected:art.tile]}>
     <Text style={art.label}>{index+1}. {item.title}</Text>
     <Text style={styles.text}>{item.status==='done'?'Done':'Pending'} · {item.kind==='routine'?'Habit':'One-off'} · Effort {item.effort}{item.schedule_time?' · '+item.schedule_time.slice(0,5):''}{item.duration_min?' · '+item.duration_min+' min':''}</Text>
     {item.status===desired&&<Text style={styles.text}>Already {desired==='done'?'done':'pending'}</Text>}
   </Pressable>)}
   {!!blockedReason&&<Text accessibilityLiveRegion="polite" style={styles.text}>{blockedReason}</Text>}
   <View style={styles.actions}>
     <Pressable accessibilityRole="button" disabled={disabled||!!blockedReason||!choice||choice.status===desired} style={[styles.button,art.primary]} onPress={onConfirm}>
       <Text style={art.label}>{disabled?'Checking…':desired==='done'?'Confirm completion':'Confirm undo'}</Text>
     </Pressable>
     <Pressable accessibilityRole="button" disabled={disabled} style={[styles.button,art.tile]} onPress={onClose}><Text style={art.label}>Keep unchanged</Text></Pressable>
   </View>
 </View>;
}
const styles=StyleSheet.create({panel:{padding:12,gap:8,borderRadius:8,borderWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.tile},
 heading:{fontSize:17,fontWeight:'800',color:blue.gold},text:{fontSize:13,lineHeight:19,color:blue.cream},
 button:{minHeight:44,padding:9,gap:3,justifyContent:'center'},actions:{flexDirection:'row',flexWrap:'wrap',gap:6}});

const paletteBase_art=art;
const paletteBase_styles=styles;
