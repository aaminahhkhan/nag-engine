import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { catchUpDays, formatProjectDate, proposeStudyCatchUp, studyMinutes, type CatchUpAvailability, type CatchUpMove, type ProjectCard, type StudyHorizon } from '@foundation/core';
import { theme } from '../theme/theme';
import { StudyAction } from './StudySessionForm';

type Review = { horizon: StudyHorizon; availability: CatchUpAvailability[]; moves: CatchUpMove[]; left: number };
const key = (move: CatchUpMove) => JSON.stringify([move.cardId,move.sessionId]);

export default function StudyCatchUpReview({ today, cards, onSave, onClose }: {
  today: string;
  cards: ProjectCard[];
  onSave: (availability: CatchUpAvailability[], moves: CatchUpMove[], horizon: StudyHorizon) => Promise<'saved'|'changed'|'protected'|'error'>;
  onClose: () => void;
}) {
  const [values,setValues] = useState<Record<string,string>>({});
  const [review,setReview] = useState<Review|null>(null);
  const [unchecked,setUnchecked] = useState<Set<string>>(new Set());
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const locked = useRef(false);
  const [horizon,setHorizon] = useState<StudyHorizon>(7);
  const days = catchUpDays(today, horizon);
  const selected = review?.moves.filter(move => !unchecked.has(key(move))) ?? [];
  const label = (day: string) => day === today ? 'Today' : formatProjectDate(day);

  function reviewPlan() {
    setError('');
    const availability: CatchUpAvailability[] = [];
    for (const day of days) {
      const value = values[day]?.trim();
      if (!value || value === '0') continue;
      const minutes = studyMinutes(value,240);
      if (minutes === null) {
        setError('Use a whole number from 0 to 240 for each day.');
        return;
      }
      availability.push({day,minutes});
    }
    if (!availability.length) {
      setError('No time entered. Leave your schedule as-is, or enter free minutes for a day.');
      return;
    }
    setUnchecked(new Set());
    setReview({availability,horizon,...proposeStudyCatchUp(cards,today,availability,horizon)});
  }

  async function save() {
    if (!review || !selected.length || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await onSave(review.availability,selected,review.horizon);
      if (result === 'changed') setError('Your study plan changed. Go back and review a fresh draft. Nothing moved.');
      if(result==='protected')setError('A protected personal window conflicts with this move or needs review. Review your protected time in Agenda and try again. Nothing moved.');
      if (result === 'error') setError('Couldn’t save the moves. Your review is still here.');
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>{review ? 'Review the moves' : 'Catch up on missed study'}</Text>
    {!review ? <>
      <Text style={styles.copy}>Enter minutes you can spare after classes, travel, and existing plans. Blank days stay free. X will leave a five-minute buffer on each day.</Text>
      <StudyAction label={horizon === 7 ? 'Show second week' : 'Show one week'} onPress={() => {
        setError('');
        setHorizon(horizon === 7 ? 14 : 7);
      }}/>
      {days.map((day,index) => <View key={day}>
        {index===7 && <Text accessibilityRole="header" style={styles.title}>Second week</Text>}
        <View style={styles.line}>
        <Text style={styles.copy}>{label(day)}</Text>
        <TextInput style={styles.field} keyboardType="number-pad" maxLength={3} placeholder="0 min"
          accessibilityLabel={'Free minutes '+label(day)} value={values[day] ?? ''}
          onChangeText={value=>setValues(current=>({...current,[day]:value}))}/>
        </View>
      </View>)}
      <View style={styles.actions}>
        <StudyAction label="Review catch-up plan" onPress={reviewPlan}/>
        <StudyAction label="Leave it as is" onPress={onClose}/>
      </View>
    </> : <>
      <Text style={styles.copy}>{review.moves.length
        ? 'Pick which sessions to move. Nothing else in Agenda will move, and this won’t schedule a new reminder.'
        : 'No missed session fits those minutes before its deadline. Nothing needs to move.'}</Text>
      {!!review.left && <Text style={styles.copy}>{review.left} {review.left===1?'session is':'sessions are'} still open. No need to fit them all in.</Text>}
      {review.moves.map(move => {
        const id = key(move), checked = !unchecked.has(id);
        return <Pressable key={id} style={styles.move} accessibilityRole="checkbox" accessibilityState={{checked,disabled:busy}}
          accessibilityLabel={'Move '+move.title} disabled={busy} onPress={()=>setUnchecked(current=>{
            const next=new Set(current); if(next.has(id))next.delete(id);else next.add(id);return next;
          })}>
          <Text style={styles.copy}>{checked ? '✓' : '□'} {move.title} · {move.minutes} min</Text>
          <Text style={styles.copy}>{formatProjectDate(move.from)} → {label(move.to)}{move.reminderTime ? ' · clears old '+move.reminderTime+' reminder' : move.plannedTime ? ' · clears old '+move.plannedTime+' study time' : ''}</Text>
        </Pressable>;
      })}
      <View style={styles.actions}>
        {!!review.moves.length && <StudyAction label={busy?'Saving…':'Save selected moves'} onPress={()=>void save()} disabled={busy||!selected.length}/>}
        <StudyAction label="Change available time" onPress={()=>{setReview(null);setError('');}} disabled={busy}/>
        <StudyAction label="Leave it as is" onPress={onClose} disabled={busy}/>
      </View>
    </>}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  panel:{padding:12,gap:8,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,backgroundColor:theme.colors.surfaceMuted},
  title:{fontWeight:'700',color:theme.colors.textPrimary,fontSize:16},
  copy:{color:theme.colors.textSecondary,lineHeight:20,fontSize:14},
  line:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  field:{minHeight:44,width:92,borderWidth:1,borderRadius:8,paddingHorizontal:10,borderColor:theme.colors.border,backgroundColor:theme.colors.surface,color:theme.colors.textPrimary},
  move:{minHeight:44,borderTopWidth:1,borderColor:theme.colors.border,paddingVertical:6},
  actions:{flexDirection:'row',gap:6,flexWrap:'wrap'},
  error:{color:theme.colors.errorText,lineHeight:20},
});
