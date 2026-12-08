import type { ViewStyle } from 'react-native';

// These boxes share the artwork's coordinate space (the backdrop fills the room).
// The armchair is the scale reference. Compare visible head and torso, not
// canvas bounds. Preserve each ground/seat anchor; the corner is naturally
// shorter because X folds his legs, not because it uses a smaller character.
export const roomPoseLayout = {
  chair: { left: '73%', top: '44.1%', width: '19%', height: '18.8%' },
  corner: { left: '52%', bottom: '36.1%', width: '30.5%', height: '17.4%' },
  rug: { left: '41.5%', bottom: '24%', width: '24.5%', height: '21.6%' },
  window: { left: '36%', bottom: '30%', width: '24%', height: '20.6%' },
  mic: { left: '59.65%', bottom: '33%', width: '15.7%', height: '19%' },
  nap: { left: '40%', bottom: '20.5%', width: '34%', aspectRatio: 718 / 678 },
} satisfies Record<string, ViewStyle>;
