import { worldPalette } from './worldPalette';
import {blueHourHome as blue} from './blueHourHome';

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
    webBackdrop: worldPalette.dusk,

    // Time-of-day 2D scene background tints (Section O)
    sceneByTime: {
      dawn: '#f4ece3',
      morning: '#f2f5ee',
      afternoon: '#eef3ed',
      evening: '#ebe9f0',
      night: '#e4e8ec',
    } as Record<TimeOfDayBand, string>,

    // Surfaces
    surface: '#fff7e8',
    surfaceMuted: blue.paper,
    surfaceDisabled: '#ece1d5',

    // Borders
    border: blue.paperBorder,
    borderSubtle: '#cfbfbc',
    borderAccent: blue.violet,

    // Text
    textPrimary: blue.ink,
    textSecondary: blue.secondary,
    textMuted: '#655676',
    textInverse: '#ffffff',

    // Brand & Accents
    primary: blue.violet,
    primaryPressed: blue.night,
    accent: '#b04e34',
    urgentBg: '#fdf0ec',
    urgentText: '#9c3622',
    coinText: worldPalette.amberInk,
    coinBg: '#fbf4e4',
    xpText: blue.violet,
    xpBg: '#efe4ce',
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
    xBubbleBg: worldPalette.dusk,
    xBubbleText: worldPalette.cream,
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
    phoneMaxHeight: 800,
    xAvatarSize: 52,
    addButtonSize: 52,
    rightRailWidth: 64,
    bottomBarHeight: 64,
  },
} as const;
