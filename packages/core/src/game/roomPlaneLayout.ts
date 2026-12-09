import type { AirplaneFlight } from './paperAirplane';

export const roomPaperBasket = {x:.81,y:.762} as const;
export const roomFoldedPlane = {x:.328,y:.525} as const;

/** Place this aim engine's normalized flight above the existing attic rug. */
export function planeOnRoomArt(frame:Pick<AirplaneFlight,'x'|'y'>) {
  const x = roomFoldedPlane.x + (frame.x-.1) * (roomPaperBasket.x-roomFoldedPlane.x)/(.82-.1);
  const y = roomFoldedPlane.y + (frame.y-.77) * (roomPaperBasket.y-roomFoldedPlane.y)/(.88-.77);
  return {x: Math.max(.18,Math.min(.93,x)), y:Math.max(.12,Math.min(roomPaperBasket.y,y))};
}
