import { StyleSheet, Text, View } from 'react-native';
import { computeTrustCeiling, getTrustTier } from '@foundation/core';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';

type TrustMeterProps = {
  trust: number;
  level: number;
  streakCurrent?: number;
  streakBest?: number;
};

/**
 * Milestone 8a plain status bar on Home:
 * Shows the current/best streak and a plain horizontal trust bar
 * (the number and the tier name: sus, wary, grudging, reluctant). No animation.
 */
export default function TrustMeter({
  trust,
  level,
  streakCurrent = 0,
  streakBest = 0,
}: TrustMeterProps) {
  const clamped = Math.max(0, Math.min(100, trust));
  const ceiling = computeTrustCeiling(level);
  const tier = getTrustTier(clamped);

  return (
    <View
      accessible
      accessibilityLabel={`Streak ${streakCurrent} days, best ${streakBest}. Trust ${clamped} of ${ceiling}, tier ${tier}`}
      style={styles.container}
    >
      <View style={styles.topRow}>
        <View style={styles.streakBlock}>
          <Text style={styles.streakLabel}>
            Streak: <Text style={styles.streakValue}>{streakCurrent}d</Text>
          </Text>
          <Text style={styles.bestLabel}>Best {streakBest}d</Text>
        </View>

        <View style={styles.trustLabelRow}>
          <Text style={styles.trustLabel}>
            Trust <Text style={styles.trustValue}>{clamped}</Text>/{ceiling}
          </Text>
          <View style={styles.tierBadge}>
            <Text style={styles.tierText}>{tier}</Text>
          </View>
        </View>
      </View>

      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${clamped}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 7,
    backgroundColor: blue.paper,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  streakBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakLabel: {
    fontSize: theme.typography.size.xs,
    color: blue.secondary,
    fontWeight: theme.typography.weight.medium,
  },
  streakValue: {
    color: blue.ink,
    fontWeight: theme.typography.weight.bold,
  },
  bestLabel: {
    fontSize: 10,
    color: blue.secondary,
  },
  trustLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trustLabel: {
    fontSize: theme.typography.size.xs,
    color: blue.secondary,
    fontWeight: theme.typography.weight.medium,
  },
  trustValue: {
    color: blue.ink,
    fontWeight: theme.typography.weight.bold,
  },
  tierBadge: {
    backgroundColor: '#e6d9bc',
    borderRadius: theme.radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tierText: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: blue.violet,
  },
  barTrack: {
    height: 6,
    borderRadius: theme.radii.pill,
    backgroundColor: '#e5e5dc',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: theme.radii.pill,
    backgroundColor: blue.violet,
  },
});
