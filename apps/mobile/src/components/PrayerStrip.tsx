import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  getPrayerTimingState,
  PRAYER_LABELS,
  type PrayerOccurrenceItem,
} from '@foundation/core';
import { theme } from '../theme/theme';

type PrayerStripProps = {
  prayers: PrayerOccurrenceItem[];
  now: Date;
  busy: boolean;
  dayLocked: boolean;
  earlyAttempts: number;
  hasLocation: boolean;
  onTogglePrayer: (item: PrayerOccurrenceItem) => void;
  onOpenDev?: () => void;
};

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function PrayerStrip({
  prayers,
  now,
  busy,
  dayLocked,
  earlyAttempts,
  hasLocation,
  onTogglePrayer,
  onOpenDev,
}: PrayerStripProps) {
  if (!hasLocation && prayers.length === 0) {
    return (
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.title}>Prayers</Text>
          {!!onOpenDev && (
            <Pressable onPress={onOpenDev}>
              <Text style={styles.setupLink}>Set location →</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.emptyHint}>
          Set your location on Developer tools (e.g. Use Faisalabad) to load today&apos;s prayer times.
        </Text>
      </View>
    );
  }

  if (prayers.length === 0) return null;

  const doneCount = prayers.filter((p) => p.status === 'done').length;

  return (
    <View style={[styles.card, dayLocked && styles.cardLocked]}>
      <View style={styles.header}>
        <Text style={styles.title}>Prayers</Text>
        <View style={styles.headerRight}>
          {dayLocked ? (
            <Text style={styles.lockedBadge}>Upcoming locked until next prayer</Text>
          ) : earlyAttempts > 0 ? (
            <Text style={styles.warnBadge}>Early {earlyAttempts}/3</Text>
          ) : null}
          <Text style={styles.counter}>
            {doneCount}/{prayers.length}
          </Text>
        </View>
      </View>

      <View style={styles.row}>
        {prayers.map((item) => {
          const timing = getPrayerTimingState(item, now, dayLocked);
          const isDone = timing === 'done';
          const isDueNow = timing === 'active';
          const isUpcoming = timing === 'upcoming';
          const isLocked = timing === 'locked';
          const isPassed = timing === 'passed';

          const statusTag = isDone
            ? '✓'
            : isLocked
              ? '🔒'
              : isDueNow
                ? 'Due'
                : isPassed
                  ? 'Mark'
                  : '';

          return (
            <Pressable
              key={item.id}
              accessibilityLabel={`${PRAYER_LABELS[item.prayer]} ${statusTag || formatClock(item.window_start)}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isDone, disabled: busy }}
              disabled={busy}
              onPress={() => onTogglePrayer(item)}
              style={({ pressed }) => [
                styles.chip,
                isDueNow && styles.chipDueNow,
                isDone && styles.chipDone,
                isUpcoming && styles.chipUpcoming,
                isPassed && styles.chipPassed,
                isLocked && styles.chipLocked,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.chipName,
                  isDueNow && styles.chipNameDueNow,
                  isDone && styles.chipNameDone,
                  isLocked && styles.chipNameLocked,
                ]}
              >
                {PRAYER_LABELS[item.prayer]}
              </Text>
              <Text style={styles.chipTime}>{formatClock(item.window_start)}</Text>
              {!!statusTag && (
                <Text
                  style={[
                    styles.chipStatus,
                    isDueNow && styles.chipStatusDueNow,
                    isDone && styles.chipStatusDone,
                    isLocked && styles.chipStatusLocked,
                  ]}
                >
                  {statusTag}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    gap: 6,
  },
  cardLocked: {
    borderColor: theme.colors.errorBorder,
    backgroundColor: '#fdf6f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  setupLink: {
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.primary,
  },
  emptyHint: {
    fontSize: theme.typography.size.xs,
    color: theme.colors.textMuted,
    lineHeight: 16,
  },
  counter: {
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
    color: theme.colors.primary,
  },
  lockedBadge: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.lockedText,
    backgroundColor: theme.colors.lockedBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: theme.radii.pill,
  },
  warnBadge: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.urgentText,
    backgroundColor: theme.colors.urgentBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: theme.radii.pill,
  },
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 2,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    backgroundColor: theme.colors.surfaceMuted,
    gap: 1,
  },
  chipDueNow: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.xpBg,
  },
  chipDone: {
    borderColor: theme.colors.borderAccent,
    backgroundColor: theme.colors.doneBg,
  },
  chipLate: {
    borderColor: '#c78a28',
    backgroundColor: theme.colors.coinBg,
  },
  chipPassed: {
    borderColor: '#d99b82',
    backgroundColor: theme.colors.urgentBg,
  },
  chipUpcoming: {
    opacity: 0.78,
  },
  chipLocked: {
    borderColor: theme.colors.errorBorder,
    backgroundColor: theme.colors.lockedBg,
    opacity: 0.85,
  },
  chipName: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textPrimary,
  },
  chipNameDueNow: {
    color: theme.colors.primary,
  },
  chipNameDone: {
    color: theme.colors.doneText,
  },
  chipNameLate: {
    color: theme.colors.coinText,
  },
  chipNameLocked: {
    color: theme.colors.lockedText,
  },
  chipTime: {
    fontSize: 9,
    color: theme.colors.textMuted,
  },
  chipStatus: {
    fontSize: 9,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textSecondary,
  },
  chipStatusDueNow: {
    color: theme.colors.primary,
  },
  chipStatusDone: {
    color: theme.colors.primary,
  },
  chipStatusLate: {
    color: theme.colors.coinText,
  },
  chipStatusLocked: {
    color: theme.colors.lockedText,
  },
  pressed: {
    opacity: 0.75,
  },
});
