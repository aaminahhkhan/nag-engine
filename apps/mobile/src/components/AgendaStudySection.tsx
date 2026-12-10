import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatProjectDate, studyAgendaItems, type StudySessionRef } from '@foundation/core';
import type { useProjectCards } from '../lib/useProjectCards';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { theme } from '../theme/theme';
import StudySessionForm, { StudyAction } from './StudySessionForm';

export default function AgendaStudySection({ projects, today, onOpenCards }: {
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?: string }; today: string; onOpenCards: () => void;
}) {
  const [editing, setEditing] = useState<StudySessionRef | null>(null);
  const {error, ready, saving, cards, changeStudy, retryLoad} = projects;
  const rows = studyAgendaItems(cards, today);
  return <View style={styles.section}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.heading}>Study sessions</Text>
      <StudyAction label="Open project cards" onPress={onOpenCards} disabled={saving} />
    </View>
    <Text style={styles.muted}>Study sessions can be rescheduled. Exam deadlines stay on the project cards.</Text>
    {!!projects.reminderStatus && <Text accessibilityLiveRegion="polite" style={styles.error}>{projects.reminderStatus}</Text>}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {!ready && (error
      ? <StudyAction label="Retry study plans" onPress={retryLoad} />
      : <Text style={styles.muted}>Opening study plans…</Text>)}
    {ready && rows.length === 0 && <Text style={styles.muted}>No linked study sessions. You can add one from an exam card.</Text>}
    {ready && rows.map(row => {
      const { session, title, deadline, group } = row;
      const label = session.topic || title;
      const ref = {cardId:row.cardId,sessionId:row.sessionId};
      const editOpen = editing?.cardId === row.cardId && editing.sessionId === row.sessionId;
      const disabled = saving || (!session.complete && group === 'upcoming');
      return <View style={styles.row} key={JSON.stringify([row.cardId,row.sessionId])}>
        <Text style={styles.title}>{label}</Text>
        <Text style={styles.muted}>{session.topic ? title+' · ' : ''}{session.day === today ? 'Today' : formatProjectDate(session.day)} · {session.minutes} min{group === 'overdue' ? ' · Missed' : ''}</Text>
        {!session.complete && !!session.reminderTime && <Text style={styles.muted}>Reminder time: {session.reminderTime}</Text>}
        {editOpen ? <StudySessionForm session={session} today={today} deadline={deadline} saving={saving}
          onCancel={() => setEditing(null)}
          onSave={async fields => {
            const ok = await changeStudy(ref,{kind:'edit',fields},today);
            if (ok) setEditing(null);
            return ok;
          }} /> : <View style={styles.actions}>
          <Pressable accessibilityRole="checkbox" aria-checked={session.complete} accessibilityLabel={'Studied: '+label} accessibilityState={{checked:session.complete,disabled}}
            disabled={disabled} onPress={() => { void changeStudy(ref,{kind:'complete',complete:!session.complete},today); }}
            style={[styles.check,disabled && styles.disabled]}>
            <Text style={styles.muted}>{session.complete ? '✓ Studied · Undo' : group === 'upcoming' ? 'Upcoming' : '□ Mark studied'}</Text>
          </Pressable>
          {!session.complete && <StudyAction label={'Edit study: '+label} onPress={() => setEditing(ref)} disabled={saving} />}
        </View>}
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  section:{gap:5,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,padding:10},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap'},
  heading:{color:blue.ink,fontSize:18,fontWeight:'700'},
  title:{color:blue.ink,fontSize:15,fontWeight:'700'},
  muted:{color:blue.secondary,fontSize:13,lineHeight:19},
  row:{padding:8,borderTopWidth:1,borderTopColor:blue.paperBorder,gap:4},
  actions:{flexDirection:'row',gap:6,flexWrap:'wrap'},
  check:{minHeight:44,justifyContent:'center',paddingHorizontal:6},
  disabled:{opacity:0.55},
  error:{color:theme.colors.errorText},
});
