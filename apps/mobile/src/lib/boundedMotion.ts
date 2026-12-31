/** Presentation-only tween clock. It never reads Date.now: civil time and
 * profile time can change independently of an in-flight screen animation. */
export type MotionEnvironment = {
  now: () => number;
  visible: () => boolean;
  requestFrame: (callback: () => void) => number;
  cancelFrame: (id: number) => void;
  onInterrupt: (settle: () => void) => () => void;
};

export function boundedCubicOut(progress: number): number {
  if (!Number.isFinite(progress)) return 1;
  const t = Math.min(1, Math.max(0, progress));
  return 1 - Math.pow(1 - t, 3);
}

/**
 * A short, bounded visual interpolation driven by monotonic elapsed time.
 * Foreground interruption settles the current target instead of replaying
 * motion when the user returns. Cancellation never writes another frame.
 */
export function startBoundedMotion(fromValue: number, toValue: number, duration: number,
  update: (value: number) => void, environment: MotionEnvironment): () => void {
  const target = Number.isFinite(toValue) ? toValue : Number.isFinite(fromValue) ? fromValue : 0;
  const from = Number.isFinite(fromValue) ? fromValue : target;
  const started = environment.now();
  if (!Number.isFinite(started) || !Number.isFinite(duration) || duration <= 0 ||
      !environment.visible() || from === target) {
    update(target);
    return () => {};
  }
  let last = started;
  let frame: number | null = null;
  let live = true;
  let detach = () => {};
  const stop = () => {
    if (!live) return false;
    live = false;
    if (frame !== null) environment.cancelFrame(frame);
    frame = null;
    detach();
    return true;
  };
  const settle = () => {
    if (stop()) update(target);
  };
  const tick = () => {
    frame = null;
    if (!live) return;
    const now = environment.now();
    // A broken monotonic source must never hide, displace or indefinitely
    // hold the user interface in an unfinished animation.
    if (!environment.visible() || !Number.isFinite(now) || now < last || now - started >= duration) {
      settle();
      return;
    }
    last = now;
    const next = from + (target - from) * boundedCubicOut((now - started) / duration);
    if (!Number.isFinite(next)) { settle(); return; }
    update(Math.min(Math.max(from, target), Math.max(Math.min(from, target), next)));
    if (live) frame = environment.requestFrame(tick);
  };
  update(from);
  detach = environment.onInterrupt(settle);
  // Also handles a synchronous interrupt while registering the listener.
  if (!live) detach();
  else frame = environment.requestFrame(tick);
  return () => { stop(); };
}
