import {useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,type ProgressBatchReview,type ProgressBatchRow} from '@foundation/core';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

export default function ChatProgressBatchReview({review,stale,saving,error,onChange,onSave,onClose}:{
 review:ProgressBatchReview;stale:boolean;saving:boolean;error:string;
 onChange:(id:string,patch:Partial<Pick<ProgressBatchRow,'note'|'selected'>>)=>void;onSave:()=>void;onClose:()=>void;
}){
 const s=usePaletteStyles(styles),a=usePaletteStyles(art),[editing,setEditing]=useState<string|null>(null);
 const count=review.rows.filter(row=>row.selected).length;
 return <View testID="chat-progress-batch" style={s.panel}>
  <Text accessibilityRole="header" style={s.title}>What you worked on</Text>
  <Text style={s.note}>{formatProjectDate(review.day)} · {count} of {review.rows.length} selected</Text>
  <Text style={s.note}>Card notes only. Tasks, study time and reminders stay unchanged.</Text>
  {review.rows.map((row,index)=><View key={row.id} style={[s.card,row.selected?row.original.kind==='exam'?s.exam:s.project:s.excluded]}>
   <View style={s.rowHeader}>
    {/* Keep the note readable independently of the selection control.
        A separate full-width editor is revealed only when requested. */}
    <View style={s.rowContent}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include progress for '+row.original.title} accessibilityState={{checked:row.selected,disabled:saving||stale}} disabled={saving||stale} onPress={()=>{onChange(row.id,{selected:!row.selected});if(editing===row.id)setEditing(null);}} style={s.select}>
        <Text style={s.heading}>{row.selected?'✓':'□'} {row.original.title}</Text><Text style={s.meta}>{row.original.kind==='exam'?'Exam':'Project'}{row.original.dueDate?' · '+formatProjectDate(row.original.dueDate):''}</Text>
      </Pressable>
      {(!row.selected||editing!==row.id)&&<Text style={s.preview} numberOfLines={row.selected?3:1}>{row.note}</Text>}
    </View>
    {row.selected&&<Pressable accessibilityRole="button" accessibilityLabel={(editing===row.id?'Finish editing note ':'Edit progress note ')+(index+1)} accessibilityHint="View or edit the full note" accessibilityState={{expanded:editing===row.id,disabled:saving||stale}} disabled={saving||stale} onPress={()=>setEditing(editing===row.id?null:row.id)} style={[a.tile,s.small]}><Text style={a.label}>{editing===row.id?'Done':'Edit'}</Text></Pressable>}
   </View>
   {row.selected&&editing===row.id?<TextInput accessibilityLabel={'Progress note '+(index+1)} multiline maxLength={400} value={row.note} editable={!saving&&!stale} onChangeText={note=>onChange(row.id,{note})} style={s.input}/>:null}
  </View>)}
  {!!(error||stale)&&<Text style={s.warning} accessibilityLiveRegion="polite">{error||'Your saved cards or calendar changed. Close this review and ask again.'}</Text>}
  <Pressable accessibilityRole="button" disabled={saving||stale||!count} accessibilityState={{disabled:saving||stale||!count}} onPress={onSave} style={[s.control,a.primary,(saving||stale||!count)&&{opacity:.6}]}><Text style={a.label}>{saving?'Saving…':'Save '+count+' progress note'+(count===1?'':'s')}</Text></Pressable>
  <Pressable accessibilityRole="button" disabled={saving} onPress={onClose} style={[s.control,a.tile]}><Text style={a.label}>Discard progress review</Text></Pressable>
 </View>;
}
const styles=StyleSheet.create({
 panel:{padding:10,gap:5,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,backgroundColor:blue.paper},
 title:{fontSize:19,fontWeight:'800',color:blue.ink},
 note:{fontSize:13,lineHeight:19,color:blue.secondary},meta:{fontSize:12,color:blue.secondary},heading:{fontSize:15,fontWeight:'800',color:blue.ink},
 card:{borderWidth:1,borderRadius:7,paddingHorizontal:8,paddingVertical:3,gap:5},exam:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},project:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},
 excluded:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},rowHeader:{flexDirection:'row',gap:8,alignItems:'center'},rowContent:{flex:1,minWidth:0},select:{minHeight:44,justifyContent:'center',gap:1},
 preview:{fontSize:14,lineHeight:20,color:blue.ink},input:{minHeight:84,padding:8,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,color:blue.ink,fontSize:14,textAlignVertical:'top'},
 small:{minWidth:48,minHeight:44,justifyContent:'center',paddingHorizontal:10},control:{minHeight:44,paddingHorizontal:10,paddingVertical:7,alignItems:'center',justifyContent:'center'},
 warning:{color:blue.ember,fontSize:13,lineHeight:19}
});
