/** Delays speech, not the physical press or event recording. */
export class PokeBurst<T> {
  private quietTimer: ReturnType<typeof setTimeout> | undefined;
  private limitTimer: ReturnType<typeof setTimeout> | undefined;
  private taps: T[] = [];

  constructor(
    private readonly deliver: (taps: T[]) => void,
    private readonly quietMs = 360,
    private readonly limitMs = 900,
  ) {}

  add(tap: T) {
    this.taps.push(tap);
    if (this.quietTimer !== undefined) clearTimeout(this.quietTimer);
    this.quietTimer = setTimeout(() => this.flush(), this.quietMs);
    if (this.limitTimer === undefined) {
      this.limitTimer = setTimeout(() => this.flush(), this.limitMs);
    }
  }

  flush() {
    const taps = this.takePending();
    if (taps.length) this.deliver(taps);
  }

  takePending() {
    const taps = this.taps;
    this.cancel();
    return taps;
  }

  cancel() {
    if (this.quietTimer !== undefined) clearTimeout(this.quietTimer);
    if (this.limitTimer !== undefined) clearTimeout(this.limitTimer);
    this.quietTimer = undefined;
    this.limitTimer = undefined;
    this.taps = [];
  }
}
