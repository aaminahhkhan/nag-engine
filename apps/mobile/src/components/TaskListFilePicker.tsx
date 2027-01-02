import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,reviewTaskTextFile,reviewNativeTaskTextFile,type TaskFileDraft} from '@foundation/core';
import AuthoredTextFilePicker,{authoredTextPickerAvailable} from './AuthoredTextFilePicker';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export const taskListFilePickerAvailable=authoredTextPickerAvailable;
export default function TaskListFilePicker({scope,today,disabled,onChoose,onClose}:{scope:string;today:string;disabled:boolean;onChoose:(draft:TaskFileDraft,scope:string)=>void;onClose:()=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons);
 return <View style={s.card} testID="task-list-file-panel">
  <Text style={s.kicker}>X · PLAN FROM A FILE</Text>
  <Text accessibilityRole="header" style={s.heading}>Bring your task list</Text>
  {!!disabled&&<Text accessibilityLiveRegion="polite" style={s.warn}>The Agenda or another review changed. Close this panel and reopen when ready. Nothing was saved.</Text>}
  <AuthoredTextFilePicker scope={scope} disabled={disabled} onChoose={onChoose}
   beforeSelection={<><Text style={s.text}>One untimed task per line. Dates and estimates are optional; no date means {formatProjectDate(today)}. You can edit before saving.</Text>
    <View style={s.example}><Text style={s.code}>{'Add tasks:\nPrepare practice test tomorrow for 25 minutes\nReview notes, important, effort: 3'}</Text></View></>}
   hideIntroWhenChosen title="Choose your authored list" copy="One .txt or .md file, 1–8 tasks. Not a completed checklist. Read on this device only; no AI or automatic save."
   testId="task-list-file-picker" inputTestId="task-list-file-input" chooseLabel="Choose task list file" busyLabel="Reading chosen task list…" reviewLabel="Review imported tasks" discardLabel="Discard selected file"
   reviewCopy="Next, choose and edit the individual tasks. Nothing has been added to Agenda or sent to AI."
   summary={draft=>draft.rows.length+' valid '+(draft.rows.length===1?'task':'tasks')+' · no reminder or completion set.'}
   decodeFile={(name,type,size,bytes)=>reviewTaskTextFile(name,type,size,bytes,today)} decodeNative={value=>reviewNativeTaskTextFile(value,today)}/>
  <Pressable accessibilityRole="button" onPress={onClose} style={[art.tile,s.action]}><Text style={art.label}>Close task file review</Text></Pressable>
 </View>;
}
const styles=StyleSheet.create({card:{padding:12,gap:9,borderWidth:1,borderRadius:10,borderColor:semantic.plan.border,backgroundColor:blue.paper},
 kicker:{fontSize:11,letterSpacing:1,fontWeight:'800',color:semantic.plan.ink},heading:{fontSize:20,lineHeight:26,fontWeight:'800',color:blue.ink},
 text:{fontSize:14,lineHeight:20,color:blue.ink},example:{padding:10,borderRadius:7,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 code:{fontSize:13,lineHeight:20,color:semantic.plan.ink},warn:{fontSize:13,lineHeight:19,color:semantic.deadline.ink,fontWeight:'700'},action:{minHeight:44,alignItems:'center',justifyContent:'center'}});
