import {profileDayKey} from '../clock/profileDay';
import {lateCompletionClock,LATE_COMPLETION_WINDOW_MS} from '../rules/detectors/lateCompletionDetector';
import {daytimeMark} from '../rules/detectors/timedCompletionDetector';
import type {HomeTaskItem} from './taskOrdering';

type SavedMark=Pick<HomeTaskItem,'id'|'occurrence_date'|'status'|'completed_at'|'scheduled_at'|'quick_mark_created_at'>;
export type CompletionCueReadKind='late'|'timed';
/** A server timestamp may be slightly ahead of the device. This tolerance
 * schedules a read only after the device catches up; it never permits a
 * future mark, a claim or an on-screen cue early. Fail quietly for larger
 * disagreement, date rollover, stale evidence and malformed clocks. */
export function planCompletionCueRead(rows:readonly SavedMark[],now:Date,day:string,zone:string,kind:CompletionCueReadKind,cooldownUntil?:string|null):{occurrenceId:string;markAt:number;delayMs:number}|null{
 const at=now.getTime();
 const inRange=(d:Date)=>kind==='late'?!!lateCompletionClock(d,zone):daytimeMark(d,zone);
 if(!Number.isFinite(at)||profileDayKey(now,zone)!==day||!inRange(now))return null;
 const ended=Date.parse(cooldownUntil??'');
 const returnMarks=kind==='timed'&&Number.isFinite(ended)&&profileDayKey(new Date(ended),zone)===day?rows.filter(r=>r.status==='done'&&r.occurrence_date===day&&!!r.completed_at&&Date.parse(r.completed_at)>=ended):[];
 let latest: {occurrenceId:string;markAt:number;delayMs:number}|null=null;
 for(const row of rows){
  if(row.status!=='done'||row.occurrence_date!==day||!row.completed_at)continue;
  const markAt=Date.parse(row.completed_at),mark=new Date(markAt),ahead=markAt-at;
  if(kind==='timed'&&!row.scheduled_at){const created=Date.parse(row.quick_mark_created_at??'');const returned=markAt<ended+600_000&&returnMarks.some(prior=>prior.id!==row.id&&markAt-Date.parse(prior.completed_at!)>=120_000);if(!returned&&(!Number.isFinite(created)||created>markAt||markAt-created>10_000))continue;}
  if(!Number.isFinite(markAt)||ahead>5000||ahead<=-LATE_COMPLETION_WINDOW_MS||profileDayKey(mark,zone)!==day||!inRange(mark))continue;
  if(!latest||markAt>latest.markAt||(markAt===latest.markAt&&row.id<latest.occurrenceId))
   latest={occurrenceId:row.id,markAt,delayMs:ahead>0?Math.ceil(ahead)+150:0};
 }
 return latest;
}
