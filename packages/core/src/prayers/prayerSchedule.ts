import {profileDayKey} from '../clock/profileDay';
export type PrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export const PRAYER_ORDER: readonly PrayerName[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export const PRAYER_LABELS: Record<PrayerName, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export interface PrayerWindowSpec {
  prayer: PrayerName;
  window_start: string; // ISO timestamptz
  window_end: string; // ISO timestamptz
}

export interface PrayerOccurrenceItem {
  id: string;
  prayer: PrayerName;
  occurrence_date: string;
  window_start: string;
  window_end: string;
  status: 'pending' | 'done' | 'skipped';
  marked_at: string | null;
  within_window: boolean | null;
  xp_awarded: number;
  coins_awarded: number;
}

export type PrayerTimingState = 'done' | 'upcoming' | 'active' | 'passed' | 'late' | 'locked';

/**
 * Default local clock windows for the 5 daily prayers (offline-safe baseline).
 * Each entry defines start/end local HH:MM on the given YYYY-MM-DD date.
 */
const DEFAULT_PRAYER_CLOCKS: Record<
  PrayerName,
  { startHour: number; startMin: number; endHour: number; endMin: number }
> = {
  fajr: { startHour: 5, startMin: 0, endHour: 6, endMin: 30 },
  dhuhr: { startHour: 12, startMin: 30, endHour: 15, endMin: 30 },
  asr: { startHour: 15, startMin: 45, endHour: 18, endMin: 0 },
  maghrib: { startHour: 18, startMin: 15, endHour: 19, endMin: 30 },
  isha: { startHour: 19, startMin: 45, endHour: 23, endMin: 59 },
};

function zonedDateTimeToUtcIso(
  occurrenceDate: string,
  hour: number,
  minute: number,
  timezone: string
): string {
  const [y, m, d] = occurrenceDate.split('-').map(Number);
  // Start with a UTC guess matching the target wall-clock components
  const guessMs = Date.UTC(y, m - 1, d, hour, minute, 0, 0);

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(new Date(guessMs));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    const zonedHour = get('hour') === 24 ? 0 : get('hour');
    const asUtcMs = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      zonedHour,
      get('minute'),
      get('second'),
      0
    );
    const offsetMs = asUtcMs - guessMs;
    return new Date(guessMs - offsetMs).toISOString();
  } catch {
    return new Date(guessMs).toISOString();
  }
}

/**
 * Pure helper generating today's 5 prayer windows in ISO UTC timestamps
 * aligned to the user's local timezone.
 */
export function buildDefaultPrayerWindows(
  occurrenceDate: string,
  timezone: string = 'UTC'
): PrayerWindowSpec[] {
  return PRAYER_ORDER.map((prayer) => {
    const clock = DEFAULT_PRAYER_CLOCKS[prayer];
    return {
      prayer,
      window_start: zonedDateTimeToUtcIso(
        occurrenceDate,
        clock.startHour,
        clock.startMin,
        timezone
      ),
      window_end: zonedDateTimeToUtcIso(
        occurrenceDate,
        clock.endHour,
        clock.endMin,
        timezone
      ),
    };
  });
}

export function getPrayerTimingState(
  item: Pick<PrayerOccurrenceItem, 'status' | 'window_start' | 'window_end'>,
  now: Date,
  earlyLocked = false
): PrayerTimingState {
  if (item.status === 'done') {
    return 'done';
  }
  const nowMs = now.getTime();
  const startMs = new Date(item.window_start).getTime();
  const endMs = new Date(item.window_end).getTime();
  if (nowMs < startMs) {
    // Only upcoming prayers are locked by the 3-attempt early lock;
    // due and past prayers remain markable!
    return earlyLocked ? 'locked' : 'upcoming';
  }
  if (nowMs <= endMs) return 'active';
  return 'passed';
}

export function sortPrayersByOrder<T extends { prayer: PrayerName }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => PRAYER_ORDER.indexOf(a.prayer) - PRAYER_ORDER.indexOf(b.prayer)
  );
}

/** A previous day's Isha can end on the current profile day. Keep its exact
 * identity available for the remainder of that day (including a late mark).
 * Do not bring unrelated historical prayer rows into today's tracker. */
export function prayerVisibleOnDay(prayer:Pick<PrayerOccurrenceItem,'prayer'|'occurrence_date'|'window_start'|'window_end'>,day:string,zone:string):boolean{
 if(prayer.occurrence_date===day)return true;
 if(prayer.prayer!=='isha'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z')))return false;
 const prior=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 return prayer.occurrence_date===prior&&Date.parse(prayer.window_start)<Date.parse(prayer.window_end)&&profileDayKey(prayer.window_end,zone)===day;
}
