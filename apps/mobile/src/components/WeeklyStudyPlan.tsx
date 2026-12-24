import {useProjectDraftGuard} from './ProjectDraftGuard';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { formatProjectDate, chapterStudyMethodLabels, studySessionClock, studyClockNeedsReview, studyMinutes, studyWeekSummary, type StudyPlan, type StudySessionChange } from '@foundation/core';
import { theme } from '../theme/theme';
import StudySessionForm, { StudyAction } from './StudySessionForm';
import StudyStarterReview from './StudyStarterReview';

const empty: StudyPlan = { targetMinutes: 0, sessions: [] };

type Props = {
  plan?: StudyPlan;
  deadline: string;
  today: string;
  timeZone: string;
  saving: boolean;
  onSave: (change: (before: StudyPlan) => StudyPlan) => Promise<boolean>;
  onChange: (id: string, change: StudySessionChange) => Promise<boolean>;
};

export default function WeeklyStudyPlan({ plan = empty, deadline, today, timeZone, saving, onSave, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [goal, setGoal] = useState(plan.targetMinutes ? String(plan.targetMinutes) : '');
  const [error, setError] = useState('');
  useProjectDraftGuard(open&&(!!editing||goal!==(plan.targetMinutes?String(plan.targetMinutes):'')));
  const summary = studyWeekSummary(plan, today);

  async function saveGoal() {
    const targetMinutes = goal.trim() ? studyMinutes(goal, 2400) : 0;
    if (targetMinutes === null) { setError('Enter a weekly goal from 1 to 2400 minutes, or leave it blank.'); return; }
    if (await onSave(before => ({ ...before, targetMinutes }))) {setError('');setGoal(targetMinutes?String(targetMinutes):'');}
  }

  return <View style={styles.root}>
    <StudyAction label={open ? 'Hide study plan' : 'Weekly study plan'} onPress={() => setOpen(value => !value)} />
    {open && <>
      <Text style={styles.note}>Choose your own study days. Showing a session in Agenda is separate from setting a reminder.</Text>
      <Text style={styles.label}>This week: {summary.done} min studied · {summary.planned} min still planned</Text>
      {plan.targetMinutes > 0 && <Text style={styles.note}>{summary.remaining} min left of your {plan.targetMinutes} min goal.</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <Text style={styles.label}>Weekly goal in minutes (optional)</Text>
      <TextInput accessibilityLabel="Weekly goal minutes" value={goal} onChangeText={setGoal}
        keyboardType="number-pad" maxLength={4} editable={!saving} style={styles.input} />
      <StudyAction label="Save weekly goal" onPress={() => void saveGoal()} disabled={saving} />
      <StudyStarterReview plan={plan} today={today} deadline={deadline} saving={saving} onSave={onSave} />
      <StudySessionForm today={today} deadline={deadline} timeZone={timeZone} saving={saving} onSave={async fields => {
        const session = { ...fields, id: Crypto.randomUUID(), complete: false };
        return onSave(before => ({...before, sessions:[...before.sessions,session]}));
      }} />
      {[...plan.sessions].sort((a,b) => a.day.localeCompare(b.day)).map(session =>
        <View key={session.id} style={styles.session}>
          <Text style={styles.label}>{formatProjectDate(session.day)} · {session.minutes} min · {session.complete ? 'Studied' : session.day < today ? 'Missed' : 'Planned'}</Text>
          {!!session.topic && <Text style={styles.note}>{session.topic}</Text>}
          {!!session.studyMethod&&<Text style={styles.note}>Study method: {chapterStudyMethodLabels[session.studyMethod]}</Text>}
          {studyClockNeedsReview(session,timeZone)&&<Text style={styles.error}>This study time needs review before an alarm can be set.</Text>}
          {!session.complete && !studyClockNeedsReview(session,timeZone) && !!studySessionClock(session) && <Text style={styles.note}>{session.reminderTime?'Reminder time: '+session.reminderTime:'Study time: '+studySessionClock(session)+' · No alert'}</Text>}
          {session.onAgenda && <Text style={styles.note}>Shown in Agenda</Text>}
          {editing === session.id ? <StudySessionForm key={session.id} session={session} today={today} deadline={deadline} timeZone={timeZone} saving={saving}
            onCancel={() => setEditing(null)}
            onSave={async fields => {
              const ok = await onChange(session.id, {kind:'edit', fields});
              if (ok) setEditing(null);
              return ok;
            }} /> : <View style={styles.row}>
            <StudyAction label={session.complete ? 'Undo studied' : 'Mark studied'} disabled={saving || (!session.complete && session.day > today)}
              onPress={() => { void onChange(session.id, {kind:'complete',complete:!session.complete}); }} />
            {!session.complete && <StudyAction label={'Edit study session'+(session.topic ? ' '+session.topic : '')}
              onPress={() => setEditing(session.id)} disabled={saving} />}
            {!session.complete && <StudyAction label="Remove session" disabled={saving} onPress={() => { void onChange(session.id, {kind:'remove'}); }} />}
          </View>}
        </View>
      )}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  root:{gap:6,borderTopWidth:1,borderTopColor:theme.colors.border,paddingTop:6},
  note:{color:theme.colors.textSecondary,fontSize:14,lineHeight:20},
  label:{color:theme.colors.textPrimary,fontWeight:'700'},
  error:{color:theme.colors.errorText},
  input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,
    backgroundColor:theme.colors.surface,color:theme.colors.textPrimary,paddingHorizontal:10},
  session:{borderLeftWidth:2,borderLeftColor:theme.colors.border,paddingLeft:8,marginVertical:4},
  row:{flexDirection:'row',flexWrap:'wrap',gap:8},
});
