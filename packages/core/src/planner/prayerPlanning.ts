import {PRAYER_LABELS,PRAYER_ORDER,type PrayerOccurrenceItem,type PrayerName} from '../prayers/prayerSchedule';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import type {ProtectedTime} from './protectedTime';
import type {NamedStudyBlock} from './taskMove';
import type {SlotCommitment} from './studySlots';

export type PrayerBreakWindow={id:string;prayer:PrayerName;date:string;zone:string;startsAt:string;endsAt:string};
export type PrayerBreakDraft={owner:string;reviewedDay:string;window:PrayerBreakWindow};
const MINUTE=60000;
export function validPrayerBreakWindow(value:unknown):value is PrayerBreakWindow{
 if(!value||typeof value!=='object')return false;
 const w=value as PrayerBreakWindow;
 if(typeof w.id!=='string'||!w.id||w.id.length>128||!PRAYER_ORDER.includes(w.prayer)||
    !validProjectDate(w.date)||typeof w.zone!=='string'||!validLifeQuestTimezone(w.zone)||
    typeof w.startsAt!=='string'||typeof w.endsAt!=='string')return false;
 const a=Date.parse(w.startsAt),b=Date.parse(w.endsAt);
 return Number.isFinite(a)&&Number.isFinite(b)&&b>a&&b-a<=24*60*MINUTE&&profileDayKey(new Date(a),w.zone)===w.date;
}
export function capturePrayerBreak(row:PrayerOccurrenceItem,owner:string,today:string,zone:string,now:Date):PrayerBreakDraft|null{
 if(!owner||!validProjectDate(today)||profileDayKey(now,zone)!==today||row.status!=='pending')return null;
 const window:PrayerBreakWindow={id:row.id,prayer:row.prayer,date:row.occurrence_date,zone,startsAt:row.window_start,endsAt:row.window_end};
 if(!validPrayerBreakWindow(window)||Date.parse(window.endsAt)<=now.getTime())return null;
 return {owner,reviewedDay:today,window};
}
export function samePrayerBreakWindow(w:PrayerBreakWindow,row:PrayerOccurrenceItem):boolean{
 return row.status==='pending'&&w.id===row.id&&w.prayer===row.prayer&&w.date===row.occurrence_date&&
  Date.parse(w.startsAt)===Date.parse(row.window_start)&&Date.parse(w.endsAt)===Date.parse(row.window_end);
}

/** Prayer counting uses exactly the five verified current-day rows. A carryover
 * Isha, unknown windows or disabled location is never treated as a miss. */
export function prayerProgressLabel(rows:readonly PrayerOccurrenceItem[],today:string,zone:string,enabled:boolean,hasLocation:boolean,checking=false):string{
 if(!enabled)return 'Prayer tracking off';
 if(!hasLocation)return 'Prayer location needed';
 if(checking)return 'Checking prayer times';
 const daily=rows.filter(row=>row.occurrence_date===today);
 if(daily.length!==5||new Set(daily.map(r=>r.id)).size!==5||
    !PRAYER_ORDER.every(name=>daily.filter(r=>r.prayer===name).length===1)||
    !daily.every(row=>['pending','done','skipped'].includes(row.status)&&validPrayerBreakWindow({
      id:row.id,prayer:row.prayer,date:row.occurrence_date,zone,startsAt:row.window_start,endsAt:row.window_end})))
   return 'Prayer times not verified';
 return daily.filter(row=>row.status==='done').length+'/5 prayers';
}

export type PrayerBreakInput={id:string;day:string;time:string;minutes:number};
/** Use only the user's explicit date/clock/minutes. The app does not choose
 * a ritual duration, mark a prayer, schedule an alarm or move other work.
 * The original window and zone are pinned to avoid reinterpretation. */
export function preparePrayerBreak(draft:PrayerBreakDraft,input:PrayerBreakInput,
 context:{owner:string;today:string;zone:string;now:Date;row:PrayerOccurrenceItem;entries:readonly ProtectedTime[];blocks:readonly NamedStudyBlock[];tasks?:readonly SlotCommitment[]}):{entry:ProtectedTime;start:string;end:string}|{error:string}{
 const w=draft.window,now=context.now.getTime();
 if(!validPrayerBreakWindow(w)||draft.owner!==context.owner||draft.reviewedDay!==context.today||w.zone!==context.zone||
    profileDayKey(context.now,context.zone)!==context.today||!samePrayerBreakWindow(w,context.row))
   return {error:'The saved prayer window changed. Return to Agenda and open a fresh review.'};
 const at=uniqueWallTimeDate(input.day,input.time,w.zone);
 if(!at||!Number.isInteger(input.minutes)||input.minutes<1||input.minutes>1440||!(/^[a-zA-Z0-9-]{1,100}$/).test(input.id))
   return {error:'Enter an exact date, a valid 24-hour clock and whole minutes.'};
 const a=at.getTime(),b=a+input.minutes*MINUTE;
 if(a<=now||a<Date.parse(w.startsAt)||b>Date.parse(w.endsAt))
   return {error:'Choose a future time completely inside the verified prayer window.'};
 if(context.entries.some(row=>row.prayerWindow?.id===w.id))return {error:'A prayer break is already reserved for this saved window. Remove it before making another.'};
 for(const block of context.blocks){
  const start=Date.parse(block.starts_at),end=Date.parse(block.ends_at);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return {error:'A saved commitment needs review before choosing a break.'};
  if(start<b&&end>a)return {error:'That time overlaps another saved commitment. Choose a different time.'};
 }
 for(const task of context.tasks??[]){
  if(task.clock&&!task.at)return {error:'A scheduled task has a clock needing review. Fix it before choosing a break.'};
  if(!task.at)continue;
  const start=Date.parse(task.at);
  if(!Number.isFinite(start)||profileDayKey(new Date(start),w.zone)!==task.day||(task.clock&&uniqueWallTimeDate(task.day,task.clock,w.zone)?.getTime()!==start))return {error:'A saved task time could not be verified.'};
  if(start>=b)continue;
  if(!task.minutes)return {error:'A scheduled task needs a duration before choosing a break.'};
  if(start+task.minutes*MINUTE>a)return {error:'That time overlaps a scheduled task. Choose a different time.'};
 }
 return {entry:{id:input.id,kind:'prayer',title:PRAYER_LABELS[w.prayer]+' prayer break',day:input.day,time:input.time,minutes:input.minutes,prayerWindow:w},start:new Date(a).toISOString(),end:new Date(b).toISOString()};
}
