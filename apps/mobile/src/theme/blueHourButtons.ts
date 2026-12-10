import { StyleSheet } from 'react-native';
import { blueHourHome as blue } from './blueHourHome';

// Home's raised, square-edged tiles and berry-colored Add Task are the source
// of truth. Keep geometry here and let each screen own layout and touch targets.
const bevel = { borderWidth: 1, borderBottomWidth: 3, borderBottomColor: blue.shadow } as const;

export const blueHourButtons = StyleSheet.create({
  tile: { ...bevel, borderRadius: 4, backgroundColor: blue.tile, borderColor: blue.tileBorder },
  primary: { ...bevel, borderRadius: 6, backgroundColor: blue.ember, borderColor: '#a96770' },
  selected: { ...bevel, borderRadius: 4, backgroundColor: blue.violet, borderColor: blue.gold },
  danger: { ...bevel, borderRadius: 4, backgroundColor: '#f1d8ce', borderColor: '#a87578', borderBottomColor: blue.ember },
  // Collapse the lower bevel on touch; no layout shift or timing dependency.
  pressed: { borderBottomColor: blue.tileBorder, opacity: .84 },
  label: { color: blue.cream, fontWeight: '700' },
  selectedLabel: { color: blue.cream, fontWeight: '800' },
  dangerLabel: { color: '#733743', fontWeight: '700' },
});
