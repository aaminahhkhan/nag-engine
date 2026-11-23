import type { ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { getTimeOfDayBand, theme } from '../theme/theme';

type PhoneFrameProps = {
  children: ReactNode;
  hour?: number;
};

/**
 * Phone-first portrait shell (~390 x up to 800).
 * On web, fits the available viewport height (capped at 800px) so the bottom bar,
 * Add-task button, and X companion stay pinned without zooming or page scrolling.
 * On native mobile, fills the viewport.
 */
export default function PhoneFrame({ children, hour }: PhoneFrameProps) {
  const { height: windowHeight } = useWindowDimensions();
  const activeHour = hour ?? new Date().getHours();
  const sceneBg = theme.colors.sceneByTime[getTimeOfDayBand(activeHour)];

  if (Platform.OS !== 'web') {
    return <View style={[styles.nativeContainer, { backgroundColor: sceneBg }]}>{children}</View>;
  }

  const verticalPad = windowHeight > theme.layout.phoneMaxHeight + 24 ? theme.spacing.md : theme.spacing.xs;
  const frameHeight = Math.max(
    360,
    Math.min(windowHeight - verticalPad * 2, theme.layout.phoneMaxHeight)
  );

  return (
    <View style={[styles.webOuter, { height: windowHeight, paddingVertical: verticalPad }]}>
      <View
        style={[
          styles.webPhoneColumn,
          { backgroundColor: sceneBg, height: frameHeight },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nativeContainer: {
    flex: 1,
    width: '100%',
  },
  webOuter: {
    width: '100%',
    backgroundColor: theme.colors.webBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xs,
    overflow: 'hidden',
  },
  webPhoneColumn: {
    width: '100%',
    maxWidth: theme.layout.phoneWidth,
    maxHeight: theme.layout.phoneMaxHeight,
    borderRadius: theme.radii.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
});
