import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {validProjectDate} from './projects';
/** ISO weekdays: Monday=1, Sunday=7. Existing daily routines keep all seven. */
export const ISO_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const WEEKDAY_LABELS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] as const;

export function normalizeRoutineDays(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 7 ||
      value.some(day => !Number.isInteger(day) || day < 1 || day > 7)) return null;
  return [...new Set<number>(value)].sort((a,b)=>a-b);
}

export function readRoutineDays(recurrence: unknown): number[] | null {
  if (!recurrence || typeof recurrence !== 'object' || !('days' in recurrence)) return null;
  return normalizeRoutineDays(recurrence.days);
}

export function routineDaysLabel(days: readonly number[]): string {
  if (days.length === 7) return 'Every day';
  if (days.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (days.join(',') === '6,7') return 'Weekends';
  return days.map(day => WEEKDAY_LABELS[day-1]?.slice(0,3)).filter(Boolean).join(' · ') || 'Choose days';
}

/** A seven-day future preview starts tomorrow, not the saved Today row. */
export function reviewRoutineClocks(today:string,days:readonly number[],clock:string,timeZone:string){
  const normalized=normalizeRoutineDays(days);
  if(!validProjectDate(today)||!normalized||(clock&&!validReminderTime(clock)))return [];
  const rows:{day:string;clock:string|null;available:boolean}[]=[];
  for(let offset=1;offset<=7;offset++){
    const date=new Date(today+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+offset);
    if(normalized.includes(date.getUTCDay()||7)){
      const day=date.toISOString().slice(0,10);
      rows.push({day,clock:clock||null,available:!clock||!!uniqueWallTimeDate(day,clock,timeZone)});
    }
  }
  return rows;
}
