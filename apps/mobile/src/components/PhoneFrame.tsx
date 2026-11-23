import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { getTimeOfDayBand, theme } from '../theme/theme';

type PhoneFrameProps = {
  children: ReactNode;
  hour?: number;
};

/**
 * Phone-first portrait shell (~360-390 x 800).
 * On web, centers a phone-width column over a dark backdrop.
 * On native mobile, fills the viewport.
 */
export default function PhoneFrame({ children, hour }: PhoneFrameProps) {
  const activeHour = hour ?? new Date().getHours();
  const sceneBg = theme.colors.sceneByTime[getTimeOfDayBand(activeHour)];

  if (Platform.OS !== 'web') {
    return <View style={[styles.nativeContainer, { backgroundColor: sceneBg }]}>{children}</View>;
  }

  return (
    <View style={styles.webOuter}>
      <View style={[styles.webPhoneColumn, { backgroundColor: sceneBg }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  nativeContainer: {
    flex: 1,
    width: '100%',
  },
  webOuter: {
    flex: 1,
    minHeight: '100%',
    width: '100%',
    backgroundColor: theme.colors.webBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xs,
  },
  webPhoneColumn: {
    width: '100%',
    maxWidth: theme.layout.phoneWidth,
    minHeight: theme.layout.phoneMinHeight,
    maxHeight: theme.layout.phoneMaxHeight,
    flex: 1,
    borderRadius: theme.radii.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
});
