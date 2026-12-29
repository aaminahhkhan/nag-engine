import {useState,type ReactNode} from 'react';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as art } from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {formatProjectDate,validProjectDate,type ChatTaskBatchRow,type TaskBatchCalendar} from '@foundation/core';

export type ChatTaskReviewRow = Omit<ChatTaskBatchRow,'durationMinutes'> & { key:string; duration:string; selected:boolean; compact?:boolean };

export default function ChatTaskBatchReview({rows, calendar, frozen, saving, blocked=false, error, today, saveLabel, saveDisabled=false, note, discardLabel, advice, onChange, onSave, onDiscard, onAgenda,onPark}: {
  rows:ChatTaskReviewRow[]; calendar?:TaskBatchCalendar; frozen:boolean; saving:boolean; blocked?:boolean; error:string; today:string; saveLabel?:string;saveDisabled?:boolean;note?:string;discardLabel?:string;advice?:ReactNode;
  onChange:(key:string,patch:Partial<ChatTaskReviewRow>)=>void; onSave:()=>void; onDiscard:()=>void; onAgenda:()=>void;onPark?:()=>void;
}) {
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

  const [editor,setEditor]=useState<string|null>(null);
  const count=rows.filter(row=>row.selected).length;
  const compact=!frozen&&rows.some(row=>row.compact);
  const disabled=frozen||saving||blocked;
  return <View style={styles.panel} testID="chat-task-batch">
    <View style={styles.intro}><Text style={styles.kicker}>X · YOUR PLAN</Text><Text accessibilityRole="header" style={styles.heading}>Review your tasks</Text><Text style={styles.count}>{count} of {rows.length} selected</Text></View>
    {calendar&&<Text style={styles.summary} testID="task-batch-calendar">Reviewed · {formatProjectDate(calendar.day)} · {calendar.zone}</Text>}
    {frozen&&!calendar&&<Text accessibilityLiveRegion="polite" style={styles.note}>Older recovery copy: checking an existing receipt only. No new tasks will be added from this copy.</Text>}
    <Text style={styles.note}>{note??(frozen
      ? 'This exact review is saved on this device. Retry safely without creating another copy.'
      : compact?'Check each date, estimate, effort and importance. Edit a task or leave it out. No reminder is set.':'Choose what to add, the date, estimated effort and time. Nothing has been saved yet; these tasks will have no reminder.')}</Text>
    {rows.map((row,index)=><View key={row.key} style={[styles.card,!row.selected&&styles.excludedCard]}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include task '+(index+1)} accessibilityHint={compact?row.title:undefined} accessibilityState={{checked:row.selected,disabled}} aria-checked={row.selected} disabled={disabled}
        onPress={()=>onChange(row.key,{selected:!row.selected})} style={[styles.control,row.selected?styles.included:styles.unselected]}>
        <Text style={row.selected?styles.includedText:styles.paperActionLabel}>{row.selected?'✓':'□'} {compact?row.title:'Task '+(index+1)+(!row.selected?' · '+row.title:'')}</Text>
      </Pressable>
      {compact&&<>
        <Text style={styles.summary}>{validProjectDate(row.day)?row.day===today?'Today · '+formatProjectDate(row.day):formatProjectDate(row.day):'Check date'} · {row.duration?row.duration+' min':'No estimate'} · Effort {row.effort}/5</Text>
        {row.important&&<View style={styles.priorityBadge}><Text style={styles.priorityLabel}>★ Important</Text></View>}
        {row.selected&&<Pressable accessibilityRole="button" accessibilityLabel={(editor===row.key?'Close task editor ':'Edit task ')+(index+1)}
          accessibilityState={{expanded:editor===row.key,disabled}} disabled={disabled} onPress={()=>setEditor(editor===row.key?null:row.key)}
          style={[styles.control,styles.unselected,styles.editButton]}><Text style={styles.paperActionLabel}>{editor===row.key?'Done':'Edit details'}</Text></Pressable>}
      </>}
      {row.selected&&(!compact||editor===row.key)&&<>
        <TextInput accessibilityLabel={'Task '+(index+1)+' title'} value={row.title} onChangeText={title=>onChange(row.key,{title})} maxLength={120} editable={!disabled} style={styles.input}/>
        <View style={styles.dateCard}><Text style={styles.label}>Agenda date (YYYY-MM-DD)</Text>
        <TextInput accessibilityLabel={'Task '+(index+1)+' date'} value={row.day} onChangeText={day=>onChange(row.key,{day})} maxLength={10} placeholder={today} placeholderTextColor={semantic.plan.ink} editable={!disabled} style={styles.input}/></View>
        <Text style={styles.label}>Estimated minutes (optional)</Text>
        <TextInput accessibilityLabel={'Task '+(index+1)+' minutes'} value={row.duration} onChangeText={duration=>onChange(row.key,{duration})} maxLength={4} keyboardType="number-pad" editable={!disabled} style={styles.input}/>
        <Text style={styles.label}>Effort · {row.effort}/5</Text>
        <View style={styles.effortActions} accessibilityRole="radiogroup" accessibilityLabel={'Task '+(index+1)+' effort'}>{[1,2,3,4,5].map(effort=><Pressable key={effort} accessibilityRole="radio" accessibilityLabel={'Task '+(index+1)+' effort '+effort}
          accessibilityState={{checked:row.effort===effort,disabled}} aria-checked={row.effort===effort} disabled={disabled} onPress={()=>onChange(row.key,{effort})}
          style={[styles.effort,row.effort===effort?styles.effortSelected:styles.unselected]}><Text style={row.effort===effort?styles.effortSelectedLabel:styles.paperActionLabel}>{effort}</Text></Pressable>)}</View>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={'Task '+(index+1)+' important'} accessibilityState={{checked:row.important,disabled}} aria-checked={row.important} disabled={disabled}
          onPress={()=>onChange(row.key,{important:!row.important})} style={[styles.control,row.important?styles.effortSelected:styles.unselected]}><Text style={row.important?styles.effortSelectedLabel:styles.paperActionLabel}>{row.important?'★ Important':'☆ Mark important'}</Text></Pressable>
      </>}
    </View>)}
    {advice}
    {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={saving||blocked||saveDisabled||count===0} onPress={onSave} style={[styles.control,art.primary,styles.primary,(saveDisabled||blocked||count===0)&&{opacity:.55}]}>
        <Text style={art.label}>{saving?'Saving…':saveLabel??(frozen?'Retry same review':'Add '+count+' selected task'+(count===1?'':'s'))}</Text>
      </Pressable>
      {!!onPark&&!frozen&&<Pressable accessibilityRole="button" disabled={saving||blocked||count===0} onPress={onPark} style={[styles.control,styles.included]}><Text style={styles.includedText}>Keep selected drafts on device</Text></Pressable>}
      <Pressable accessibilityRole="button" disabled={saving||blocked} onPress={onDiscard} style={[styles.control,styles.unselected]}><Text style={styles.paperActionLabel}>{discardLabel??(frozen?'Close unconfirmed review':'Discard task review')}</Text></Pressable>
      {frozen&&<Pressable accessibilityRole="button" disabled={saving} onPress={onAgenda} style={[styles.control,styles.unselected]}><Text style={styles.paperActionLabel}>Check Agenda</Text></Pressable>}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  panel:{padding:12,gap:10,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10,backgroundColor:semantic.plan.surface},
  intro:{gap:3},
  kicker:{color:semantic.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:1},
  heading:{color:semantic.plan.ink,fontSize:18,fontWeight:'800'},
  count:{color:semantic.plan.ink,fontSize:13,fontWeight:'700'},
  note:{color:semantic.plan.ink,fontSize:14,lineHeight:21},
  error:{padding:8,borderRadius:5,backgroundColor:semantic.deadline.surface,color:semantic.deadline.ink,fontSize:14,lineHeight:20},
  card:{gap:7,padding:8,borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
  excludedCard:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},
  summary:{color:semantic.plan.ink,fontSize:13,lineHeight:19,paddingHorizontal:3},
  priorityBadge:{alignSelf:'flex-start',paddingHorizontal:8,paddingVertical:4,borderRadius:5,borderWidth:1,borderColor:semantic.pending.border,backgroundColor:semantic.pending.surface},
  priorityLabel:{color:semantic.pending.ink,fontSize:12,fontWeight:'800'},
  editButton:{alignSelf:'flex-start',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},
  label:{color:blue.ink,fontSize:13,fontWeight:'600'},
  dateCard:{gap:5,padding:6,borderRadius:5,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
  input:{minHeight:44,paddingHorizontal:10,borderColor:blue.paperBorder,borderWidth:1,borderRadius:5,backgroundColor:blue.paper,color:blue.ink},
  control:{minHeight:44,paddingHorizontal:9,paddingVertical:6,justifyContent:'center'},
  included:{...art.tile,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},
  includedText:{color:semantic.care.ink,fontWeight:'800'},
  unselected:{...art.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.secondary},
  paperActionLabel:{color:blue.ink,fontWeight:'700'},
  effort:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
  effortSelected:{...art.selected,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderBottomColor:semantic.pending.ink},
  effortSelectedLabel:{color:semantic.pending.ink,fontWeight:'800'},
  primary:{alignSelf:'stretch',alignItems:'center'},
  actions:{gap:6},
  effortActions:{flexDirection:'row',flexWrap:'wrap',gap:2},
});

const paletteBase_art=art;
const paletteBase_styles=styles;
