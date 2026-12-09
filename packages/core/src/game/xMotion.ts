import { frameForX, type XBody, type XFrame, type XPose, DEFAULT_X_BODY } from './xProportions';

/** Deterministic world-space movement; no sprite resizing during a walk. */
export type XMovement = Readonly<{ fromX: number; toX: number; durationMs: number; elapsedMs: number; pose: 'walk' | 'stand' }>;

export function movementFrame(
  movement: XMovement,
  body: XBody = DEFAULT_X_BODY,
): XFrame {
  const { fromX, toX, durationMs, elapsedMs, pose } = movement;
  if (![fromX, toX, durationMs, elapsedMs].every(Number.isFinite)) {
    throw new Error('Movement values must be finite');
  }
  if (durationMs <= 0) throw new Error('Movement duration must be positive');
  const progress = Math.max(0, Math.min(1, elapsedMs / durationMs));
  const centerX = fromX + (toX - fromX) * progress;
  return frameForX(progress >= 1 ? 'stand' : pose, centerX, body);
}

/** 
 * Sit/stand transitions require dedicated matching animation artwork.
 * This model interpolates the vertical bounds and chair-to-floor contact,
 * but never scales the sprite or changes its horizontal body width.
 * Rendering must supply frames drawn for these dimensions; do not stretch PNGs.
 */
export function transitionFrame(
  direction: 'sit-to-stand' | 'stand-to-sit',
  progressInput: number,
  centerX: number,
  body: XBody = DEFAULT_X_BODY,
): XFrame {
  if (!Number.isFinite(progressInput)) throw new Error('Transition progress must be finite');
  const p = Math.max(0, Math.min(1, progressInput));
  const t = direction === 'sit-to-stand' ? p : 1 - p;
  const seated = frameForX('sit', centerX, body);
  const standing = frameForX('stand', centerX, body);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const height = lerp(seated.height, standing.height);
  const footY = lerp(seated.footY, standing.footY);
  return {
    pose: direction === 'sit-to-stand' ? 'rise' : 'settle',
    left: seated.left,
    top: footY - height,
    width: seated.width,
    height,
    footY,
    scale: 1,
  };
}
