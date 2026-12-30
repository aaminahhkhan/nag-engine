import {visualSemantics as meaning} from '../theme/visualSemantics';
import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { uniqueWallTimeDate, studySessionClock, studySlotDay, validateStudySession, type StudySession, type StudySessionFields } from '@foundation/core';
import { requestNotificationPermissions } from '../lib/notifications';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';

export function StudyAction({label, accessibilityLabel, onPress, disabled = false, blueHourReview = false, comfortable=false}: {
  label: string; accessibilityLabel?: string; onPress: () => void; disabled?: boolean; blueHourReview?: boolean; comfortable?:boolean;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const styles=usePaletteStyles(paletteBase_styles);

  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} disabled={disabled}
    style={[styles.action, blueHourReview && review.lightLink, comfortable&&{minWidth:48,minHeight:48}, disabled && styles.disabled]}><Text style={[styles.link, blueHourReview && review.actionText]}>{label}</Text></Pressable>;
}

export default function StudySessionForm({session, today, deadline, timeZone, saving, onSave, onCancel}: {
  session?: StudySession; today: string; deadline: string; timeZone: string; saving: boolean;
  onSave: (fields: StudySessionFields) => Promise<boolean>; onCancel?: () => void;
}) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const [day, setDay] = useState(session?.day ?? today);
  const [minutes, setMinutes] = useState(String(session?.minutes ?? 25));
  const [topic, setTopic] = useState(session?.topic ?? '');
  const [onAgenda, setOnAgenda] = useState(session?.onAgenda === true);
  const [planOn,setPlanOn]=useState(!!session && !!studySessionClock(session));
  const [reminderOn, setReminderOn] = useState(!!session?.reminderTime);
  const [time, setTime] = useState(session?studySessionClock(session)??'':'');
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  useProjectDraftGuard(!added&&(!!session||day!==today||minutes!=='25'||!!topic.trim()||onAgenda||planOn||reminderOn||!!time));
  const pending = useRef(false);
  const tomorrow=studySlotDay(today,1);
  const quickDays=[{label:"Today",date:studySlotDay(today,0)},{label:"Tomorrow",date:tomorrow}];

  async function save() {
    if (saving || added || pending.current) return;
    const cleanDay = day.trim();
    const result = validateStudySession(cleanDay, minutes, today, deadline);
    if ('error' in result) { setError(result.error); return; }
    const plannedTime=planOn?time.trim():null;
    const reminderTime = reminderOn ? plannedTime : null;
    if (planOn) {
      const at = uniqueWallTimeDate(cleanDay, plannedTime ?? '', timeZone);
      if (!at) { setError('Enter a valid 24-hour time (e.g. 18:30) that occurs once on this date in your profile time zone.'); return; }
      if (at <= new Date()) { setError('Choose a study start time in the future, or leave it untimed.'); return; }
    }
    pending.current = true;
    try {
      if (reminderOn && Platform.OS !== 'web') await requestNotificationPermissions().catch(() => false);
      if (await onSave({ day:cleanDay, minutes:result.minutes, topic:topic.trim(), onAgenda, plannedTime, reminderTime })) {
        setError('');
        if (!session) { setTopic(''); setPlanOn(false); setReminderOn(false); setTime(''); setAdded(true); }
      }
    } finally {
      pending.current = false;
    }
  }

  if(added&&!session)return <View testID="study-added-summary" style={styles.savedPanel}><Text accessibilityLiveRegion="polite" style={styles.savedText}>Study session saved</Text><Pressable accessibilityRole="button" onPress={()=>setAdded(false)} disabled={saving} style={styles.secondaryChoice}><Text style={styles.choiceText}>Add another session</Text></Pressable></View>;
  return <View style={styles.root}>
    <Text style={styles.label}>{session ? 'Edit study session' : 'Choose a day and duration'}</Text>
    <View style={styles.quickDays}>{quickDays.map(({label,date})=>{const selected=day===date,disabled=saving||!date||!!deadline&&date>deadline;return <Pressable key={label} accessibilityRole="button" accessibilityLabel={"Study "+label.toLowerCase()} accessibilityState={{selected,disabled}} aria-pressed={selected} disabled={disabled} onPress={()=>{if(date){setDay(date);setAdded(false);setError('');}}} style={({pressed})=>[styles.quickDay,selected&&buttonArt.selected,disabled&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={[styles.link,selected&&buttonArt.selectedLabel]}>{selected?"✓ ":""}{label}</Text></Pressable>;})}</View>
    <TextInput testID={session?"study-edit-day":undefined} accessibilityLabel="Study day" placeholder="YYYY-MM-DD" value={day} onChangeText={value => { setDay(value); setAdded(false); }}
      maxLength={10} editable={!saving} style={styles.input} />
    <TextInput accessibilityLabel="Study minutes" value={minutes} onChangeText={value => { setMinutes(value); setAdded(false); }}
      keyboardType="number-pad" maxLength={3} editable={!saving} style={styles.input} />
    {session?.chapterId&&<Text style={styles.note}>This session is linked to a syllabus chapter. Edit its date or duration; its topic stays linked.</Text>}
    <TextInput accessibilityLabel="Study topic" value={topic} onChangeText={value => { setTopic(value); setAdded(false); }} placeholder="Topic (optional)"
      maxLength={100} editable={!saving&&!session?.chapterId} style={styles.input} />
    <Pressable accessibilityLabel="Show in Agenda" accessibilityRole="checkbox" aria-checked={onAgenda} accessibilityState={{checked:onAgenda}}
      disabled={saving} onPress={() => { setOnAgenda(value => !value); setAdded(false); }} style={[styles.secondaryChoice,onAgenda&&styles.choiceSelected]}>
      <Text style={[styles.choiceText,onAgenda&&styles.choiceSelectedText]}>{onAgenda ? '✓' : '□'} Show in Agenda</Text>
    </Pressable>
    <Pressable testID={session?"study-edit-clock":undefined} accessibilityLabel="Choose a study start time" accessibilityRole="checkbox" aria-checked={planOn}
      accessibilityState={{checked:planOn}} disabled={saving} style={[styles.secondaryChoice,planOn&&styles.choiceSelected]}
      onPress={()=>{setPlanOn(!planOn);if(planOn)setReminderOn(false);setAdded(false);}}>
      <Text style={[styles.choiceText,planOn&&styles.choiceSelectedText]}>{planOn?'✓':'□'} Choose a study start time</Text>
    </Pressable>
    <Pressable testID={session?"study-edit-reminder":undefined} accessibilityLabel="Set a reminder" accessibilityRole="checkbox" aria-checked={reminderOn}
      accessibilityState={{checked:reminderOn}} disabled={saving} style={[styles.secondaryChoice,reminderOn&&styles.choiceSelected]}
      onPress={() => { setReminderOn(!reminderOn); if(!reminderOn)setPlanOn(true); setAdded(false); }}>
      <Text style={[styles.choiceText,reminderOn&&styles.choiceSelectedText]}>{reminderOn ? '✓' : '□'} Set a reminder</Text>
    </Pressable>
    {planOn && <>
      <Text style={styles.label}>Study start (24-hour, {timeZone})</Text>
      <TextInput accessibilityLabel={reminderOn?"Study reminder time":"Study start time"} value={time} placeholder="18:30" maxLength={5}
        editable={!saving} onChangeText={setTime} style={styles.input} />
      {!reminderOn && <Text style={styles.note}>Reserves this time in your plan without a notification.</Text>}
      {reminderOn && Platform.OS === 'web' && <Text style={styles.note}>Browser preview saves the time but does not send phone alerts.</Text>}
    </>}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <View style={styles.row}>
      <Pressable accessibilityRole="button" onPress={()=>void save()} disabled={saving} style={[buttonArt.primary,styles.primarySave,saving&&styles.disabled]}><Text style={buttonArt.label}>{session?'Save study changes':'Add study session'}</Text></Pressable>
      {!!onCancel && <StudyAction label="Cancel edit" onPress={onCancel} disabled={saving} />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root:{gap:6},
  savedPanel:{gap:6,padding:8,borderRadius:8,borderWidth:1,borderColor:meaning.done.border,backgroundColor:meaning.done.surface},
  savedText:{fontSize:13,fontWeight:'800',color:meaning.done.ink},
  secondaryChoice:{minHeight:44,justifyContent:'center',borderWidth:1,borderColor:meaning.plan.border,borderRadius:8,backgroundColor:theme.colors.surface,paddingHorizontal:9,paddingVertical:6,alignSelf:'flex-start'},
  choiceSelected:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.ink,borderWidth:2},
  choiceText:{fontSize:13,fontWeight:'700',color:meaning.plan.ink},choiceSelectedText:{fontWeight:'800'},
  primarySave:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:12,paddingVertical:7,flexGrow:1},
  quickDays:{flexDirection:"row",gap:8},quickDay:{...buttonArt.tile,flex:1,minHeight:44,alignItems:"center",justifyContent:"center",padding:6},
  row:{flexDirection:'row',flexWrap:'wrap',columnGap:8},
  action:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:6 },
  link:{ ...buttonArt.label },
  disabled:{opacity:0.55},
  label:{color:theme.colors.textPrimary,fontWeight:'700'},
  error:{color:theme.colors.errorText},
  note:{color:theme.colors.textSecondary},
  input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,
    backgroundColor:theme.colors.surface,color:theme.colors.textPrimary,paddingHorizontal:10},
});

const paletteBase_review=review;
const paletteBase_styles=styles;
const paletteBase_buttonArt=buttonArt;
