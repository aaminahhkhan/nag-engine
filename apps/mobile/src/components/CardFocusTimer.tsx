import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { focusDurations, focusRemainingMs, type FocusAction, type FocusSession } from '@foundation/core';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { StudyAction } from './StudySessionForm';

export default function CardFocusTimer({ session, disabled, anotherCardActive, onAction }: {
  session?: FocusSession;
  disabled: boolean;
  anotherCardActive: boolean;
  onAction: (action: FocusAction) => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const remaining = session ? focusRemainingMs(session, now) : 0;
  const running = session?.endAtMs != null && remaining > 0;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);

  if (!session) return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>Focus timer</Text>
    {anotherCardActive ? <Text style={styles.copy}>A focus session is open on another card.</Text> : <>
      <Text style={styles.copy}>Start a session, then log it when you finish.</Text>
      <View style={styles.actions}>
        {focusDurations.map(minutes => <StudyAction key={minutes} label={`Focus for ${minutes} min`} disabled={disabled}
          onPress={() => {
            setNow(Date.now());
            onAction({ kind: 'start', minutes, id: Crypto.randomUUID() });
          }} />)}
      </View>
    </>}
  </View>;

  const seconds = Math.ceil(remaining / 1000);
  const countdown = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>Focus timer</Text>
    <Text accessibilityLiveRegion="polite" style={styles.copy}>
      {remaining === 0 ? 'Session ready to log' : running ? 'Focus session running' : 'Focus session paused'}
    </Text>
    <Text style={styles.countdown}>{countdown}</Text>
    <View style={styles.actions}>
      {remaining === 0 ? (
        <StudyAction label="Log focus session" disabled={disabled} onPress={() => onAction({ kind: 'log', id: session.id })} />
      ) : (
        <StudyAction label={running ? 'Pause focus' : 'Resume focus'} disabled={disabled}
          onPress={() => {
            setNow(Date.now());
            onAction({ kind: running ? 'pause' : 'resume', id: session.id });
          }} />
      )}
      {confirmDiscard ? <>
        <StudyAction label="Confirm discard" disabled={disabled} onPress={() => {
          setConfirmDiscard(false);
          onAction({ kind: 'discard', id: session.id });
        }} />
        <StudyAction label="Keep session" onPress={() => setConfirmDiscard(false)} />
      </> : <StudyAction label="Discard session" disabled={disabled} onPress={() => setConfirmDiscard(true)} />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: blue.paper, borderColor: blue.paperBorder, borderWidth: 1, borderRadius: 12, padding: 10, gap: 5 },
  title: { color: blue.ink, fontWeight: '700', fontSize: 16 },
  copy: { color: blue.secondary, fontSize: 13 },
  countdown: { color: blue.ink, fontWeight: '700', fontSize: 24, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
