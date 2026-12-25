import {usePaletteStyles} from '../theme/PlayerPalette';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatProjectDate, studySessionClock, studyClockNeedsReview, studyAgendaItems, makeStudyFocusSeed, type StudyFocusSeed, type StudySessionRef } from '@foundation/core';
import type { useProjectCards } from '../lib/useProjectCards';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import StudySessionForm, { StudyAction } from './StudySessionForm';

export default function AgendaStudySection({ blueHourReview = false, projects, today, onOpenCards, onFocusStudy, selectedStudy, onShowAll }: {
  blueHourReview?: boolean;
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?: string }; today: string; onOpenCards: () => void; onFocusStudy?:(seed:StudyFocusSeed)=>void; selectedStudy?:StudySessionRef|null; onShowAll?:()=>void;
}) {
  const review=usePaletteStyles(paletteBase_review);
  const styles=usePaletteStyles(paletteBase_styles);

  const [editing, setEditing] = useState<StudySessionRef | null>(null);
  const {error, ready, saving, cards, changeStudy, retryLoad} = projects;
  const allRows = studyAgendaItems(cards, today);
  const rows = selectedStudy ? allRows.filter(row=>row.cardId===selectedStudy.cardId&&row.sessionId===selectedStudy.sessionId) : allRows;
  return <View style={[styles.section, blueHourReview && review.panel]}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.title, blueHourReview && review.heading]}>Study sessions</Text>
      <StudyAction blueHourReview={blueHourReview} label="Open project cards" onPress={onOpenCards} disabled={saving} />
    </View>
    {selectedStudy && <StudyAction blueHourReview={blueHourReview} label="All study sessions" disabled={saving} onPress={()=>{setEditing(null);onShowAll?.();}} />}
    {!!projects.reminderStatus && <Text accessibilityLiveRegion="polite" style={styles.error}>{projects.reminderStatus}</Text>}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {!ready && (error
      ? <StudyAction blueHourReview={blueHourReview} label="Retry study plans" onPress={retryLoad} />
      : <Text style={[styles.muted, blueHourReview && review.body]}>Opening study plans…</Text>)}
    {ready && rows.length === 0 && <Text style={[styles.muted, blueHourReview && review.body]}>{selectedStudy?'This study session is no longer linked to Agenda.':'No linked study sessions. You can add one from an exam card.'}</Text>}
    {ready && rows.map(row => {
      const { session, title, deadline, group } = row;
      const label = session.topic || title;
      const ref = {cardId:row.cardId,sessionId:row.sessionId};
      const editOpen = editing?.cardId === row.cardId && editing.sessionId === row.sessionId;
      const disabled = saving || (!session.complete && group === 'upcoming');
      const card=cards.find(c=>c.id===row.cardId);
      const focusSeed=card&&makeStudyFocusSeed(projects.ownerId,today,projects.timeZone,card,session);
      return <View style={[styles.row, blueHourReview && review.divider]} key={JSON.stringify([row.cardId,row.sessionId])}>
        <Text style={[styles.title, blueHourReview && review.ink]}>{label}</Text>
        <Text style={[styles.muted, blueHourReview && review.body]}>{session.topic ? title+' · ' : ''}{session.day === today ? 'Today' : formatProjectDate(session.day)} · {session.minutes} min{group === 'overdue' ? ' · Missed' : ''}</Text>
        {studyClockNeedsReview(session,projects.timeZone)&&<Text accessibilityLiveRegion="polite" style={styles.error}>This study time needs review. Edit the time or leave it untimed; no alarm is scheduled.</Text>}
        {!session.complete && !studyClockNeedsReview(session,projects.timeZone) && !!studySessionClock(session) && <Text style={[styles.muted, blueHourReview && review.body]}>{session.reminderTime?'Reminder time: '+session.reminderTime:'Study time: '+studySessionClock(session)+' · No alert'}</Text>}
        {editOpen ? <StudySessionForm session={session} today={today} deadline={deadline} timeZone={projects.timeZone} saving={saving}
          onCancel={() => setEditing(null)}
          onSave={async fields => {
            const ok = await changeStudy(ref,{kind:'edit',fields},today);
            if (ok) setEditing(null);
            return ok;
          }} /> : <View style={styles.actions}>
          <Pressable accessibilityRole="checkbox" aria-checked={session.complete} accessibilityLabel={'Studied: '+label} accessibilityState={{checked:session.complete,disabled}}
            disabled={disabled} onPress={() => { void changeStudy(ref,{kind:'complete',complete:!session.complete},today); }}
            style={[styles.check,disabled && styles.disabled]}>
            <Text style={[styles.muted, blueHourReview && review.body]}>{session.complete ? '✓ Studied · Undo' : group === 'upcoming' ? 'Upcoming' : '□ Mark studied'}</Text>
          </Pressable>
          {!session.complete && <StudyAction blueHourReview={blueHourReview} label='Edit' accessibilityLabel={'Edit study: '+label} onPress={() => setEditing(ref)} disabled={saving} />}
          {focusSeed&&onFocusStudy&&<StudyAction blueHourReview={blueHourReview} label={card?.focusSession?.studyTarget?.id===session.id?'Continue focus':'Focus '+session.minutes+' min'} accessibilityLabel={'Focus study: '+label} onPress={()=>onFocusStudy(focusSeed)} disabled={saving}/>}
        </View>}
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  section:{gap:5,borderRadius:12,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface,padding:10},
  header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap'},
  title:{color:theme.colors.textPrimary,fontSize:15,fontWeight:'700'},
  muted:{color:theme.colors.textSecondary,fontSize:13,lineHeight:19},
  row:{padding:8,borderTopWidth:1,borderTopColor:theme.colors.border,gap:4},
  actions:{flexDirection:'row',gap:6,flexWrap:'wrap'},
  check:{minHeight:44,justifyContent:'center',paddingHorizontal:6},
  disabled:{opacity:0.55},
  error:{color:theme.colors.errorText},
});

const paletteBase_review=review;
const paletteBase_styles=styles;
