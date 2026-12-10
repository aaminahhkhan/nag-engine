import { StyleSheet, Text, View } from 'react-native';
import type { previewAgendaDay } from '@foundation/core';
import { theme } from '../theme/theme';

export default function AgendaDayPreview({ plan, timeZone }: {
  plan: ReturnType<typeof previewAgendaDay>;
  timeZone: string;
}) {
  const clock = new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' });
  const time = (iso: string) => clock.format(new Date(iso));
  const hasDetails = plan.slots.length || plan.overlaps.length || plan.unscheduled.length || plan.needsDetails.length;
  return (
    <View testID="agenda-day-preview" style={styles.preview} accessibilityLiveRegion="polite">
      <Text accessibilityRole="header" style={styles.heading}>Rest of today</Text>
      <Text style={styles.body}>Based on your Agenda and timed study sessions. Nothing is saved or moved.</Text>
      {!!plan.restMinutes && <Text style={styles.body}>First {plan.restMinutes} min kept free of new suggestions.</Text>}
      {!hasDetails && <Text style={styles.body}>Nothing to plan right now. You can leave the time open.</Text>}
      {!!plan.overlaps.length && <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.heading}>Times overlap</Text>
        {plan.overlaps.map(({ ids, titles }) => (
          <Text key={JSON.stringify(ids)} style={styles.body}>{titles.join(' and ')}</Text>
        ))}
      </View>}
      {!!plan.slots.length && <View style={styles.group}>
        {plan.slots.map(slot => (
          <View key={slot.id} style={styles.row}>
            <Text style={styles.heading}>{slot.title}</Text>
            <Text style={styles.body}>{time(slot.startAt)} – {time(slot.endAt)} · {slot.fixed ? 'Already scheduled' : 'Suggestion'}</Text>
          </View>
        ))}
      </View>}
      {!!plan.unscheduled.length && <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.heading}>Doesn’t fit today</Text>
        {plan.unscheduled.map(task => <Text key={task.id} style={styles.body}>{task.title}</Text>)}
      </View>}
      {!!plan.needsDetails.length && <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.heading}>Needs an estimate</Text>
        {plan.needsDetails.map(task => <Text key={task.id} style={styles.body}>{task.title}</Text>)}
        {plan.needsDetails.some(task => task.scheduled) &&
          <Text style={styles.body}>X won’t suggest work after a scheduled task until it knows when that task ends.</Text>}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { gap: theme.spacing.xs, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.borderSubtle },
  heading: { color: theme.colors.textPrimary, fontWeight: theme.typography.weight.semibold, fontSize: theme.typography.size.sm },
  body: { color: theme.colors.textSecondary, fontSize: theme.typography.size.sm },
  group: { gap: theme.spacing.xxs, paddingTop: theme.spacing.xs },
  row: { gap: 2, paddingVertical: theme.spacing.xxs },
});
