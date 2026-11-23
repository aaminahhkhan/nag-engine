export type TimeOfDayBand = 'dawn' | 'morning' | 'afternoon' | 'evening' | 'night';

export function getTimeOfDayBand(hour: number): TimeOfDayBand {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export const theme = {
  colors: {
    // Outer web backdrop behind the centered phone column
    webBackdrop: '#181c1a',

    // Time-of-day 2D scene background tints (Section O)
    sceneByTime: {
      dawn: '#f4ece3',
      morning: '#f2f5ee',
      afternoon: '#eef3ed',
      evening: '#ebe9f0',
      night: '#e4e8ec',
    } as Record<TimeOfDayBand, string>,

    // Surfaces
    surface: '#ffffff',
    surfaceMuted: '#f7f9f6',
    surfaceDisabled: '#eaeeea',

    // Borders
    border: '#cfd8d1',
    borderSubtle: '#dfe6e0',
    borderAccent: '#174d3c',

    // Text
    textPrimary: '#172c24',
    textSecondary: '#4d6057',
    textMuted: '#72827a',
    textInverse: '#ffffff',

    // Brand & Accents
    primary: '#174d3c',
    primaryPressed: '#10382b',
    accent: '#b04e34',
    urgentBg: '#fdf0ec',
    urgentText: '#9c3622',
    coinText: '#8a5a14',
    coinBg: '#fbf4e4',
    xpText: '#174d3c',
    xpBg: '#e7f2ec',
    doneBg: '#edf3ef',
    doneText: '#5c7167',
    lockedBg: '#f6e7e5',
    lockedText: '#8c2f24',

    // Error & Status
    errorBg: '#fdecea',
    errorBorder: '#d97a70',
    errorText: '#8e281f',

    // X Companion
    xAvatarBg: '#1c2421',
    xAvatarBorder: '#3a4a43',
    xAvatarText: '#f5f7f6',
    xBubbleBg: '#1f2824',
    xBubbleText: '#f4f7f5',
    xBubbleBorder: '#33423b',
  },

  typography: {
    fontFamily: {
      regular: 'System',
      medium: 'System',
      bold: 'System',
    },
    size: {
      xs: 11,
      sm: 12,
      md: 14,
      base: 15,
      lg: 18,
      xl: 22,
      xxl: 28,
    },
    weight: {
      regular: '400' as const,
      medium: '500' as const,
      semibold: '600' as const,
      bold: '700' as const,
    },
    lineHeight: {
      tight: 16,
      normal: 20,
      relaxed: 22,
    },
  },

  spacing: {
    xxs: 4,
    xs: 6,
    sm: 10,
    md: 14,
    lg: 18,
    xl: 24,
  },

  radii: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 22,
    pill: 999,
  },

  layout: {
    phoneWidth: 390,
    phoneMinHeight: 800,
    phoneMaxHeight: 860,
    xAvatarSize: 56,
    addButtonSize: 56,
    rightRailWidth: 64,
    bottomBarHeight: 68,
  },
} as const;
