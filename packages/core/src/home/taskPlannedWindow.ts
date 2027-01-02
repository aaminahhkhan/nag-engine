import type {HomeTaskItem} from './taskOrdering';
import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,type UniqueWallTimeResolver} from '../notifications/studyReminders';

/** Display-only classification. A planned window is not evidence that work
 * started, was missed, or finished. Only exact same-day saved clocks qualify. */
export function verifiedTaskPlannedStart(task:Pick<HomeTaskItem,'schedule_time'|'scheduled_at'|'occurrence_date'>,zone:string,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):number|null{
 const wall=task.schedule_time?.match(/^([01]\d|2[0-3]):[0-5]\d(?::00(?:\.0+)?)?$/)?.[0].slice(0,5);
 const saved=task.scheduled_at&&/(?:Z|[+-]\d{2}:\d{2})$/.test(task.scheduled_at)?Date.parse(task.scheduled_at):NaN;
 const expected=wall?resolve(task.occurrence_date,wall,zone)?.getTime():undefined;
 return Number.isFinite(saved)&&expected===saved?saved:null;
}
export type TaskPlannedPhase='later'|'window'|'passed'|'start_reached'|'review'|null;
export function taskPlannedPhase(task:Pick<HomeTaskItem,'status'|'schedule_time'|'scheduled_at'|'duration_min'|'occurrence_date'>,now:Date,zone:string,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):TaskPlannedPhase{
 if(task.status!=='pending'||!zone||!Number.isFinite(now.getTime())||profileDayKey(now,zone)!==task.occurrence_date)return null;
 if(!task.schedule_time&&!task.scheduled_at)return null;
 const saved=verifiedTaskPlannedStart(task,zone,resolve);
 if(saved===null)return 'review';
 if(now.getTime()<saved)return 'later';
 const duration=task.duration_min;
 if(typeof duration!=='number'||!Number.isInteger(duration)||duration<1||duration>1440)return 'start_reached';
 return now.getTime()<saved+duration*60000?'window':'passed';
}
export const taskPlannedPhaseLabel={later:'Later today',window:'Planned now',passed:'Planned time passed',start_reached:'Start time reached',review:'Check saved time'} as const;
