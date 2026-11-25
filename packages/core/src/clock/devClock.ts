export class DevClock {
  private offsetMinutes: number;

  constructor(offsetMinutes = 0) {
    this.offsetMinutes = Math.trunc(offsetMinutes) || 0;
  }

  public getOffsetMinutes(): number {
    return this.offsetMinutes;
  }

  public setOffsetMinutes(minutes: number): void {
    this.offsetMinutes = Math.trunc(minutes) || 0;
  }

  public isShifted(): boolean {
    return this.offsetMinutes !== 0;
  }

  public now(realNow: Date = new Date()): Date {
    if (this.offsetMinutes === 0) return new Date(realNow.getTime());
    return new Date(realNow.getTime() + this.offsetMinutes * 60_000);
  }

  public formatBanner(): string | null {
    return formatDevClockBanner(this.offsetMinutes);
  }
}

export function formatDevClockBanner(offsetMinutes: number): string | null {
  const mins = Math.trunc(offsetMinutes) || 0;
  if (mins === 0) return null;

  const sign = mins > 0 ? '+' : '-';
  const abs = Math.abs(mins);
  const days = Math.floor(abs / 1440);
  const hours = Math.floor((abs % 1440) / 60);
  const remMins = abs % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (remMins > 0 || parts.length === 0) parts.push(`${remMins}m`);

  return `DEV CLOCK ${sign}${parts.join(' ')}`;
}

export function computeAddOffsetMinutes(currentOffsetMinutes: number, deltaMinutes: number): number {
  return (Math.trunc(currentOffsetMinutes) || 0) + (Math.trunc(deltaMinutes) || 0);
}

/**
 * Computes the total dev_clock_offset_minutes needed to jump to the next prayer window
 * (or `beforeMinutes` before the next prayer window).
 * When `beforeMinutes === 0`, lands 1 minute after `window_start` so the window is active.
 */
export function computeOffsetToNextPrayer(
  realNow: Date,
  currentOffsetMinutes: number,
  prayers: Array<{ window_start: string }>,
  beforeMinutes = 0
): number | null {
  const effectiveMs = realNow.getTime() + (Math.trunc(currentOffsetMinutes) || 0) * 60_000;
  const upcomingStarts = prayers
    .map((p) => new Date(p.window_start).getTime())
    .filter((ms) => !Number.isNaN(ms) && ms > effectiveMs + beforeMinutes * 60_000)
    .sort((a, b) => a - b);

  if (upcomingStarts.length === 0) return null;

  const targetMs =
    beforeMinutes > 0
      ? upcomingStarts[0] - beforeMinutes * 60_000
      : upcomingStarts[0] + 60_000;

  return Math.round((targetMs - realNow.getTime()) / 60_000);
}

/**
 * Computes the total dev_clock_offset_minutes needed to land at 00:05 tomorrow
 * in the user's IANA timezone (relative to the current effective clock).
 */
export function computeOffsetToTomorrow0005(
  realNow: Date,
  currentOffsetMinutes: number,
  timezone: string
): number {
  const effectiveNow = new Date(realNow.getTime() + (Math.trunc(currentOffsetMinutes) || 0) * 60_000);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'UTC',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(effectiveNow);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const minutesSinceMidnight = hour * 60 + minute;
  const minutesUntilTomorrow0005 = 1440 - minutesSinceMidnight + 5;

  return (Math.trunc(currentOffsetMinutes) || 0) + minutesUntilTomorrow0005;
}
