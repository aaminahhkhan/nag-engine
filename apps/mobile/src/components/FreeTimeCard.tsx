import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { chooseFreeTimeTask, type HomeTaskItem } from '@foundation/core';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { theme } from '../theme/theme';

export default function FreeTimeCard({ tasks, now, restPreference = 0, expanded, onToggleExpanded }: {
  tasks: HomeTaskItem[];
  now: Date;
  restPreference?: number;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const [choice, setChoice] = useState<{ until: Date; rest: boolean; skipPreference?:boolean } | null>(null);
  const result = choice && choice.until.getTime() > now.getTime()
    ? chooseFreeTimeTask(tasks, now, choice.until, {rest:choice.rest,reserveFirstMinutes:choice.skipPreference?0:restPreference})
    : null;
  let message: string | null = null;
  if (result?.kind === 'task') message = `${result.task.title} · about ${result.task.duration_min} min`;
  if (result?.kind === 'rest') message = 'Take a break. Your tasks will still be here.';
  if (result?.kind === 'rest_buffer') message = 'Your rest preference covers this gap. No work suggested.';
  if (result?.kind === 'missing_duration') message = 'Add an estimate to a task so X can tell whether it fits.';
  if (result?.kind === 'next_commitment') message = 'Nothing fits around your scheduled tasks. Keep the gap free.';
  if (result?.kind === 'no_fit') message = 'Nothing on today’s list fits. It’s okay to leave the time open.';
  const pick = (minutes: number, rest = false) => setChoice({ until: new Date(now.getTime() + minutes * 60_000), rest });
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        aria-expanded={expanded} onPress={onToggleExpanded} style={styles.summary}>
        <Text style={[styles.heading, styles.summaryTitle]}>Find a task or take a break</Text>
        <Text style={styles.optionText}>{expanded ? 'Hide' : 'Show'}</Text>
      </Pressable>
      {expanded && <View style={styles.details}>
        <Text style={styles.caption}>Ask X to find a task that fits, or use the gap to rest. Nothing on your schedule moves.</Text>
        <View style={styles.options}>
          {[15, 25, 45].map((minutes) => (
            <Pressable key={minutes} accessibilityRole="button" accessibilityLabel={`Suggest work for ${minutes} minutes`}
              onPress={() => pick(minutes)} style={styles.option}>
              <Text style={styles.optionText}>{minutes} min</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => pick(15, true)} style={styles.option}>
            <Text style={styles.optionText}>Rest</Text>
          </Pressable>
        </View>
        {!!message && (
          <View style={styles.result} accessibilityLiveRegion="polite">
            <Text style={styles.heading}>{message}</Text>
            {result?.kind === 'task' && (
              <Text style={styles.caption}>{result.task.important ? 'Marked important. ' : ''}
                Fits with time to spare.</Text>
            )}
            {!!result?.reservedRestMinutes && <>
              <Text style={styles.caption}>{result.reservedRestMinutes} min kept free for rest.</Text>
              <Pressable accessibilityRole="button" style={styles.clear}
                onPress={()=>setChoice(current=>current?{...current,skipPreference:true}:null)}>
                <Text style={styles.optionText}>Skip rest this time</Text>
              </Pressable>
            </>}
            <Pressable accessibilityRole="button" onPress={() => setChoice(null)} style={styles.clear}>
              <Text style={styles.optionText}>Clear suggestion</Text>
            </Pressable>
          </View>
        )}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: blue.paper, borderRadius: theme.radii.md, borderWidth: 1,
    borderColor: blue.paperBorder, paddingHorizontal: theme.spacing.sm, gap: theme.spacing.xs,
  },
  details: { gap: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  summary: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  summaryTitle: { flexShrink: 1 },
  heading: {
    color: blue.ink, fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  caption: { color: blue.secondary, fontSize: theme.typography.size.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  option: {
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radii.sm,
    paddingHorizontal: theme.spacing.sm, minHeight: 44, justifyContent: 'center',
  },
  optionText: { color: blue.violet, fontWeight: theme.typography.weight.semibold },
  result: { paddingTop: theme.spacing.xs, gap: theme.spacing.xxs },
  clear: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
});
