import {usePaletteStyles} from '../theme/PlayerPalette';
import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { catchUpDays, formatProjectDate, validReminderTime, taskClockNeedsReview, type HomeTaskItem } from '@foundation/core';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import { StudyAction } from './StudySessionForm';

export default function TaskMoveForm({task,today,timezone,busy,onClose,onSave,initialDay,initialTime,reviewOnly=false,blueHourReview=false}:{
  blueHourReview?: boolean; task: HomeTaskItem; today:string; timezone:string; busy:boolean; initialDay?:string; initialTime?:string; reviewOnly?:boolean; onClose:()=>void;
  onSave:(day:string,time:string)=>Promise<string|null>;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const [time,setTime] = useState(initialTime ?? '');
  const [day,setDay] = useState(initialDay ?? task.occurrence_date);
  const repair=task.kind==='routine'&&taskClockNeedsReview(task);
  const days=catchUpDays(today).filter(value=>!repair||value===task.occurrence_date);
  const [error,setError] = useState('');
  const locked = useRef(false);
  const canMove = Number.isInteger(task.duration_min) && (task.duration_min ?? 0)>0;
  const close = () => { if (!locked.current && !busy) onClose(); };
  const panel = usePanelKeyboard('task-move', close);
  const title = repair?'Review routine time':reviewOnly?'Review suggested time':'Move task';
  const save = async () => {
    if (!canMove || busy || locked.current) return;
    const next=time.trim();
    if (!days.includes(day)) {setError('Choose one of the available days.');return;}
    if (!validReminderTime(next)) {setError('Enter a time like 18:30.');return;}
    locked.current = true;setError('');
    try { const result=await onSave(day,next); if(result)setError(result); }
    finally { locked.current=false; }
  };
  return <Modal visible transparent animationType="fade" onRequestClose={close}>
    <View style={styles.backdrop}>
      <View ref={panel} style={[styles.panel,blueHourReview&&review.panel]} accessibilityViewIsModal
        role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
        accessibilityLabel={title}>
        <Text accessibilityRole="header" style={[styles.title,blueHourReview&&review.heading]}>{title}</Text>
        <Text style={[styles.copy,blueHourReview&&review.body]}>{task.title}{repair?' · '+formatProjectDate(task.occurrence_date)+' · intended '+task.schedule_time?.slice(0,5):task.schedule_time ? ' · currently '+task.schedule_time.slice(0,5) : ' · no time set'}</Text>
        <Text style={[styles.copy,blueHourReview&&review.body]}>{canMove ? repair?'Choose a real local time in '+timezone+'. Only this entry changes; the routine’s recurring clock and other days stay the same.':reviewOnly
          ? `Schedule this task for ${day===today?'today':formatProjectDate(day)} at ${time} (${timezone}). Only this task changes.`
          : 'Pick a day and time in '+timezone+'. Your other plans won’t move.' : 'Add an estimated duration in Edit first so LifeQuest can check what fits.'}</Text>
        {canMove && !reviewOnly && !repair && <View style={styles.actions}>{days.map(value=>(
          <StudyAction blueHourReview={blueHourReview} key={value} label={(value===day?'✓ ':'')+(value===today?'Today':formatProjectDate(value))}
            onPress={()=>{setDay(value);setError('');}} disabled={busy}/>
        ))}</View>}
        {canMove && !reviewOnly && <TextInput accessibilityLabel="New task time" placeholder="18:30" maxLength={5} autoCorrect={false}
          value={time} onChangeText={value=>{setTime(value);setError('');}} editable={!busy} style={styles.field}/>}
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        <View style={styles.actions}>
          <StudyAction blueHourReview={blueHourReview} label={repair||reviewOnly?'Cancel review':'Cancel move'} onPress={close} disabled={busy}/>
          {canMove && <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void save()}
            style={({pressed})=>[styles.save,buttonArt.primary,busy&&styles.disabled,pressed&&buttonArt.pressed]}>
            <Text style={buttonArt.label}>{busy?'Saving…':repair?'Save this entry only':reviewOnly?'Save suggested time':'Save new time'}</Text>
          </Pressable>}
        </View>
      </View>
    </View>
  </Modal>;
}
const styles=StyleSheet.create({
  backdrop:{flex:1,backgroundColor:'#17262e99',justifyContent:'center',alignItems:'center',padding:18},
  panel:{width:'100%',maxWidth:350,borderRadius:12,borderWidth:1,borderColor:theme.colors.border,padding:14,gap:10,backgroundColor:theme.colors.surface},
  title:{fontSize:17,fontWeight:'700',color:theme.colors.textPrimary},
  copy:{fontSize:14,lineHeight:20,color:theme.colors.textSecondary},
  field:{minHeight:44,paddingHorizontal:10,borderRadius:8,borderWidth:1,borderColor:theme.colors.border,color:theme.colors.textPrimary},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
  save:{minHeight:44,paddingHorizontal:12,justifyContent:'center'},
  disabled:{opacity:.55},
  error:{color:theme.colors.errorText,lineHeight:20},
});

const paletteBase_review=review;
const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
