import {usePaletteStyles} from '../theme/PlayerPalette';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as art } from '../theme/blueHourButtons';
import type { ChatTaskBatchRow } from '@foundation/core';

export type ChatTaskReviewRow = Omit<ChatTaskBatchRow,'durationMinutes'> & { key:string; duration:string; selected:boolean };

export default function ChatTaskBatchReview({rows, frozen, saving, blocked=false, error, today, saveLabel, saveDisabled=false, note, discardLabel, onChange, onSave, onDiscard, onAgenda,onPark}: {
  rows:ChatTaskReviewRow[]; frozen:boolean; saving:boolean; blocked?:boolean; error:string; today:string; saveLabel?:string;saveDisabled?:boolean;note?:string;discardLabel?:string;
  onChange:(key:string,patch:Partial<ChatTaskReviewRow>)=>void; onSave:()=>void; onDiscard:()=>void; onAgenda:()=>void;onPark?:()=>void;
}) {
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

  const count=rows.filter(row=>row.selected).length;
  const disabled=frozen||saving||blocked;
  return <View style={styles.panel} testID="chat-task-batch">
    <Text accessibilityRole="header" style={styles.heading}>Review your tasks</Text>
    <Text style={styles.note}>{note??(frozen
      ? 'This exact review is saved on this device. Retry safely without creating another copy.'
      : 'Choose what to add, the date, estimated effort and time. Nothing has been saved yet; these tasks will have no reminder.')}</Text>
    {rows.map((row,index)=><View key={row.key} style={styles.card}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include task '+(index+1)} accessibilityState={{checked:row.selected,disabled}} disabled={disabled}
        onPress={()=>onChange(row.key,{selected:!row.selected})} style={[styles.control,row.selected?art.selected:art.tile]}>
        <Text style={art.label}>{row.selected?'✓':'□'} Task {index+1}{!row.selected?' · '+row.title:''}</Text>
      </Pressable>
      {row.selected&&<>
        <TextInput accessibilityLabel={'Task '+(index+1)+' title'} value={row.title} onChangeText={title=>onChange(row.key,{title})} maxLength={120} editable={!disabled} style={styles.input}/>
        <Text style={styles.label}>Agenda date (YYYY-MM-DD)</Text>
        <TextInput accessibilityLabel={'Task '+(index+1)+' date'} value={row.day} onChangeText={day=>onChange(row.key,{day})} maxLength={10} placeholder={today} placeholderTextColor={blue.gold} editable={!disabled} style={styles.input}/>
        <Text style={styles.label}>Estimated minutes (optional)</Text>
        <TextInput accessibilityLabel={'Task '+(index+1)+' minutes'} value={row.duration} onChangeText={duration=>onChange(row.key,{duration})} maxLength={4} keyboardType="number-pad" editable={!disabled} style={styles.input}/>
        <Text style={styles.label}>Effort · {row.effort}/5</Text>
        <View style={styles.effortActions}>{[1,2,3,4,5].map(effort=><Pressable key={effort} accessibilityRole="radio" accessibilityLabel={'Task '+(index+1)+' effort '+effort}
          accessibilityState={{checked:row.effort===effort,disabled}} disabled={disabled} onPress={()=>onChange(row.key,{effort})}
          style={[styles.effort,row.effort===effort?art.selected:art.tile]}><Text style={art.label}>{effort}</Text></Pressable>)}</View>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={'Task '+(index+1)+' important'} accessibilityState={{checked:row.important,disabled}} disabled={disabled}
          onPress={()=>onChange(row.key,{important:!row.important})} style={[styles.control,row.important?art.selected:art.tile]}><Text style={art.label}>{row.important?'★ Important':'☆ Mark important'}</Text></Pressable>
      </>}
    </View>)}
    {!!error&&<Text accessibilityLiveRegion="polite" style={styles.note}>{error}</Text>}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={saving||blocked||saveDisabled||count===0} onPress={onSave} style={[styles.control,art.primary,(saveDisabled||blocked)&&{opacity:.55}]}>
        <Text style={art.label}>{saving?'Saving…':saveLabel??(frozen?'Retry same review':'Add '+count+' selected task'+(count===1?'':'s'))}</Text>
      </Pressable>
      {!!onPark&&!frozen&&<Pressable accessibilityRole="button" disabled={saving||blocked||count===0} onPress={onPark} style={[styles.control,art.tile]}><Text style={art.label}>Keep selected drafts on device</Text></Pressable>}
      <Pressable accessibilityRole="button" disabled={saving||blocked} onPress={onDiscard} style={[styles.control,art.tile]}><Text style={art.label}>{discardLabel??(frozen?'Close unconfirmed review':'Discard task review')}</Text></Pressable>
      {frozen&&<Pressable accessibilityRole="button" disabled={saving} onPress={onAgenda} style={[styles.control,art.tile]}><Text style={art.label}>Check Agenda</Text></Pressable>}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  panel:{padding:12,gap:10,borderColor:blue.tileBorder,borderWidth:1,borderRadius:10,backgroundColor:blue.tile},
  heading:{color:blue.cream,fontSize:18,fontWeight:'800'},
  note:{color:blue.cream,fontSize:14,lineHeight:21},
  card:{gap:7,padding:8,borderRadius:6,borderWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},
  label:{color:blue.cream,fontSize:13},
  input:{minHeight:44,paddingHorizontal:10,borderColor:blue.tileBorder,borderWidth:1,borderRadius:5,backgroundColor:blue.night,color:blue.cream},
  control:{minHeight:44,paddingHorizontal:9,paddingVertical:6,justifyContent:'center'},
  effort:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
  effortActions:{flexDirection:'row',flexWrap:'wrap',gap:2},
});

const paletteBase_art=art;
const paletteBase_styles=styles;
