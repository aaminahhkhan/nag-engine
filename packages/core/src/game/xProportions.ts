/**
 * Pixel-room character scale model.
 * Use one canonical body size and floor anchor across animation poses.
 * All values are in room-world pixels, independent of viewport scale.
 */
export type XPose = 'sit' | 'stand' | 'walk' | 'turn' | 'rise' | 'settle';
export type XBody = Readonly<{
  standingHeight: number;
  seatedHeight: number;
  width: number;
  floorY: number;
  chairSeatY: number;
  chairX: number;
}>;
export type XFrame = Readonly<{
  pose: XPose;
  left: number;
  top: number;
  width: number;
  height: number;
  footY: number;
  scale: number;
}>;
export const DEFAULT_X_BODY: XBody = Object.freeze({
  standingHeight: 112,
  seatedHeight: 78,
  width: 48,
  floorY: 254,
  chairSeatY: 212,
  chairX: 146,
});
/**
 * A pose changes silhouette/height, never character scale. For seated X the
 * contact point is the chair; for standing/walking it is the floor.
 * CSS must transform the whole room (not X independently) for responsiveness.
 */
export function frameForX(
  pose: XPose,
  centerX: number,
  body: XBody = DEFAULT_X_BODY,
): XFrame {
  for (const n of [centerX,body.standingHeight,body.seatedHeight,body.width,body.floorY,body.chairSeatY,body.chairX]) {
    if (!Number.isFinite(n)) throw new Error('X geometry must be finite');
  }
  if (body.standingHeight <= 0 || body.seatedHeight <= 0 || body.width <= 0) {
    throw new Error('X dimensions must be positive');
  }
  if (!['sit','stand','walk','turn','rise','settle'].includes(pose)) throw new Error('Invalid X pose');
  if (body.seatedHeight > body.standingHeight) throw new Error('Seated X cannot exceed standing height');
  if (body.chairSeatY > body.floorY) throw new Error('Chair seat must not be below floor');
  const seated = pose === 'sit' || pose === 'settle';
  const height = seated ? body.seatedHeight : body.standingHeight;
  const anchorY = seated ? body.chairSeatY : body.floorY;
  return {
    pose,
    left: centerX - body.width / 2,
    top: anchorY - height,
    width: body.width,
    height,
    footY: anchorY,
    scale: 1,
  };
}
export function xRoomToViewport(
  frame: XFrame,
  roomScale: number,
): XFrame {
  if (!Number.isFinite(roomScale) || roomScale <= 0) throw new Error('Invalid room scale');
  return {
    ...frame,
    left: frame.left * roomScale,
    top: frame.top * roomScale,
    width: frame.width * roomScale,
    height: frame.height * roomScale,
    footY: frame.footY * roomScale,
    scale: roomScale,
  };
}
