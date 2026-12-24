import { useEffect, useRef, useState,type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { parseCheckInMinutes, planDayCheckIn, type CheckInStage, type CheckInValues, type HomeTaskItem, type NamedStudyBlock } from '@foundation/core';
import { StudyAction } from './StudySessionForm';
import { theme } from '../theme/theme';

export default function DayCheckIn({stage, checkedInAt, tasks, studyBlocks, timeZone, ready, onLeaving, onClose, onResult, excluded, restPreference=0, values, onValues, previewNonce=0,departureReview,protectedChanged=false}: {
  stage: CheckInStage; checkedInAt: number; tasks: HomeTaskItem[];
  studyBlocks: readonly NamedStudyBlock[]; timeZone: string; ready: boolean;
  onLeaving: () => void; onClose: () => void; onResult: (text: string, suggestedId?: string) => void;
  excluded: ReadonlySet<string>; restPreference?:number;
  departureReview?:ReactNode;protectedChanged?:boolean;
  values:CheckInValues;onValues:(values:Partial<CheckInValues>)=>void;previewNonce?:number;
}) {
  const {travel,rest,window}=values;
  const handledPreview=useRef(0);
  const [error, setError] = useState('');
  function preview() {
    if (!ready) {
      setError("I can’t check your Agenda and study plans right now. You can still choose Just rest.");
      return;
    }
    const trip = stage === 'home' ? 0 : parseCheckInMinutes(travel, 240);
    const breakTime = parseCheckInMinutes(rest, 240);
    const workWindow = parseCheckInMinutes(window, 240);
    if (trip === null || breakTime === null || workWindow === null) {
      setError('Enter 0 to 240 minutes for each estimate. Use 0 if you don’t need that time.');
      return;
    }
    const plan = planDayCheckIn(tasks, {checkedInAt:new Date(checkedInAt), now:new Date(),
      travel:trip, rest:breakTime, window:workWindow, exclude:excluded, timeZone, studyBlocks});
    const show = (date: Date) => date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZone});
    if (plan.kind === 'invalid') {
      setError('I couldn’t read the check-in time. Nothing was changed.'); return;
    }
    if (plan.kind === 'expired') {
      onResult('That check-in has expired. Tell me when you’re leaving or when you’re home.'); return;
    }
    if (plan.kind === 'no_window') {
      onResult('There’s no work window left in that estimate. I’m leaving the time open. Nothing moved.'); return;
    }
    const lead = stage === 'leaving' ? 'Estimated home at '+show(plan.arrival)+'. ' : '';
    if (plan.kind === 'unknown_time') {
      onResult(lead+'I can’t confirm the time for “'+plan.task.title+'”. I’m leaving the time open. Nothing moved.'); return;
    }
    if (plan.kind === 'commitment') {
      onResult(lead+'“'+plan.task.title+'” conflicts with that plan. I won’t move it or add another task.'); return;
    }
    const open = show(plan.startsAt)+' to '+show(plan.endsAt);
    const boundary = plan.next ? ' before “'+plan.next.title+'”' : '';
    if (plan.choice.kind !== 'task') {
      onResult(lead+'After rest, you have '+open+boundary+'. Nothing on your flexible list fits. No need to fill it.'); return;
    }
    onResult(lead+'After rest, '+open+' is open'+boundary+'. If you want to work, “'+
      plan.choice.task.title+'” fits ('+plan.choice.task.duration_min+' min). No tasks or reminders changed.', plan.choice.task.id);
  }

  useEffect(()=>{if(previewNonce>handledPreview.current){handledPreview.current=previewNonce;preview();}},[previewNonce]);
  useEffect(()=>setError(''),[travel,rest,window]);

  if (stage === 'tentative') return <View style={styles.box}>
    <Text style={styles.note}>Nothing moves for a maybe. Tell X when you actually leave.</Text>
    <View style={styles.row}>
      <StudyAction label="Leaving now" onPress={onLeaving}/>
      <StudyAction label="Keep my plan" onPress={onClose}/>
    </View>
  </View>;
  return <View style={styles.box}>
    <Text accessibilityRole="header" style={styles.title}>{stage === 'home' ? 'Home check-in' : 'Leaving check-in'}</Text>
    <Text style={styles.note}>Protect travel and rest first. X only suggests work if you ask.</Text>
    {departureReview}
    {stage === 'leaving' && <TextInput accessibilityLabel="Travel minutes" placeholder="Travel minutes" value={travel}
      onChangeText={travel=>onValues({travel})} keyboardType="number-pad" maxLength={3} style={styles.input}/>}
    {!!restPreference && <Text style={styles.note}>Your usual rest time is filled in. Change it if today is different.</Text>}
    <TextInput accessibilityLabel="Rest minutes" placeholder="Rest minutes" value={rest}
      onChangeText={rest=>onValues({rest})} keyboardType="number-pad" maxLength={3} style={styles.input}/>
    <TextInput accessibilityLabel="Free minutes after rest" placeholder="Free minutes after rest" value={window}
      onChangeText={window=>onValues({window})} keyboardType="number-pad" maxLength={3} style={styles.input}/>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <View style={styles.row}>
      <StudyAction label="See what fits" onPress={preview}/>
      <StudyAction label="Just rest" onPress={() => onResult(protectedChanged?'Take the time to rest. Your confirmed early finish stays saved; no task or reminder changed.':'Take the time to rest. Nothing moved and no reminder was added.')}/>
      <StudyAction label="Cancel check-in" onPress={onClose}/>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  box:{gap:8, padding:12,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,backgroundColor:theme.colors.surfaceMuted},
  title:{color:theme.colors.textPrimary,fontWeight:'700',fontSize:17},
  note:{color:theme.colors.textSecondary,fontSize:14,lineHeight:20},
  row:{flexDirection:'row',flexWrap:'wrap',gap:8},
  input:{minHeight:44,paddingHorizontal:10,color:theme.colors.textPrimary,borderRadius:8,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface},
  error:{color:theme.colors.errorText},
});
