import { StyleSheet, Text, View } from 'react-native';
import { computeTrustCeiling, getTrustTier } from '@foundation/core';
import { theme } from '../theme/theme';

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
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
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
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weight.medium,
  },
  streakValue: {
    color: theme.colors.textPrimary,
    fontWeight: theme.typography.weight.bold,
  },
  bestLabel: {
    fontSize: 10,
    color: theme.colors.textMuted,
  },
  trustLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trustLabel: {
    fontSize: theme.typography.size.xs,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weight.medium,
  },
  trustValue: {
    color: theme.colors.textPrimary,
    fontWeight: theme.typography.weight.bold,
  },
  tierBadge: {
    backgroundColor: theme.colors.xpBg,
    borderRadius: theme.radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tierText: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.primary,
  },
  barTrack: {
    height: 6,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.surfaceDisabled,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.primary,
  },
});
