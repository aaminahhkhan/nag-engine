import { StyleSheet, Text, View } from 'react-native';

type CooldownLockoutOverlayProps = {
  remainingMs: number;
  shutdownsToday: number;
};

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function CooldownLockoutOverlay({
  remainingMs,
  shutdownsToday,
}: CooldownLockoutOverlayProps) {
  if (remainingMs <= 0) return null;

  return (
    <View style={styles.overlay} testID="cooldownOverlay">
      <View style={styles.card}>
        <Text style={styles.icon}>✕</Text>
        <Text style={styles.title}>get out.</Text>
        <Text accessibilityRole="alert" style={styles.subtitle}>
          X paused the app after repeated teasing. It will reopen when the timer ends.
        </Text>
        <Text style={styles.timer}>{formatCountdown(remainingMs)}</Text>
        <Text style={styles.meta}>Shutdowns today: {Math.max(1, shutdownsToday)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 12, 16, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 999,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#161a22',
    borderWidth: 1,
    borderColor: '#7a2f2a',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  icon: {
    fontSize: 38,
    fontWeight: '800',
    color: '#e05a47',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#f5f5f7',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#a8b0be',
    textAlign: 'center',
  },
  timer: {
    fontSize: 42,
    fontWeight: '800',
    color: '#ff8a75',
    marginTop: 4,
  },
  meta: {
    fontSize: 12,
    color: '#7d8696',
  },
});
