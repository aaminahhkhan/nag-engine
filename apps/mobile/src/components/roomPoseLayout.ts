import type { ViewStyle } from 'react-native';

// These boxes share the artwork's coordinate space (the backdrop fills the room).
// Calibrated against the visible head, not the image canvas: chair frames are
// 73×116, corner 80×84, standing 80×112, and mic 60×120.
export const roomPoseLayout = {
  chair: { left: '73%', top: '44.1%', width: '19%', height: '18.8%' },
  corner: { left: '52%', bottom: '36.1%', width: '30.5%', height: '17.4%' },
  rug: { left: '42.5%', bottom: '24%', width: '22.5%', height: '18.8%' },
  window: { left: '36.75%', bottom: '30%', width: '22.5%', height: '18.8%' },
  mic: { left: '59%', bottom: '33%', width: '17%', height: '18%' },
  nap: { left: '30.5%', bottom: '20.5%', width: '36%', height: '7.1%' },
} satisfies Record<string, ViewStyle>;
