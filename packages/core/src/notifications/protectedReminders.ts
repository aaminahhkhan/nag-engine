import {profileDayKey} from '../clock/profileDay';
import {validProjectDate} from '../planner/projects';
import {validProtectedTime,protectedDateCancelled,protectedClockForDate,type ProtectedTime} from '../planner/protectedTime';
import {uniqueWallTimeDate,validReminderTime} from './studyReminders';

export type ProtectedReminderTarget={owner:string;windowId:string;day:string;clock:string;zone:string;atMs:number};
export type ProtectedReminderItem={id:string;at:Date;target:ProtectedReminderTarget};
const DAY=86400000,MAX_PROTECTED_ALERTS=14;
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00Z')+n*DAY).toISOString().slice(0,10);
function occurs(row:ProtectedTime,day:string){
 return row.days?day>=row.day&&row.days.includes(new Date(day+'T00:00Z').getUTCDay()||7)&&!protectedDateCancelled(row,day):day===row.day;
}
const minutes=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3,5));
function quiet(clock:string,start?:string|null,end?:string|null){
 if(!start||!end||!validReminderTime(start)||!validReminderTime(end))return false;
 const at=minutes(clock),a=minutes(start),b=minutes(end);
 return a<=b?at>=a&&at<b:at>=a||at<b;
}
const eligible=(row:ProtectedTime)=>validProtectedTime(row)&&row.reminderEnabled===true&&(row.kind==='meal'||row.kind==='hydration');
/** Explicit optional health-neutral alerts, independent of task rewards. No
 * completion, inferred water intake, catch-up alerts or medical advice. */
export function computeProtectedReminderPlan(rows:readonly ProtectedTime[],owner:string,now:Date,settings:{enabled:boolean;timeZone:string;quietStart?:string|null;quietEnd?:string|null}){
 const items:ProtectedReminderItem[]=[];let quietCount=0,unresolvedCount=0;
 const today=profileDayKey(now,settings.timeZone);
 if(!owner||!today||!settings.enabled)return {items,quietCount,unresolvedCount,overflowCount:0};
 for(const row of rows){
  if(!eligible(row))continue;
  for(let offset=0;offset<7;offset++){
   const day=shift(today,offset);if(!occurs(row,day))continue;
   const clock=protectedClockForDate(row,day),at=uniqueWallTimeDate(day,clock,settings.timeZone);
   if(!at){unresolvedCount++;continue;}
   if(at<=now)continue;
   if(quiet(clock,settings.quietStart,settings.quietEnd)){quietCount++;continue;}
   const target={owner,windowId:row.id,day,clock,zone:settings.timeZone,atMs:at.getTime()};
   items.push({id:'lq-protected:'+JSON.stringify([owner,row.id,day,clock,settings.timeZone,target.atMs]),at,target});
  }
 }
 items.sort((a,b)=>a.at.getTime()-b.at.getTime()||a.id.localeCompare(b.id));
 return {items:items.slice(0,MAX_PROTECTED_ALERTS),quietCount,unresolvedCount,overflowCount:Math.max(0,items.length-MAX_PROTECTED_ALERTS)};
}
export function parseProtectedReminderTarget(raw:unknown):ProtectedReminderTarget|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>;
 if(r.kind!=='protected-reminder'||typeof r.owner!=='string'||!r.owner||typeof r.windowId!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(r.windowId)||
    typeof r.day!=='string'||!validProjectDate(r.day)||typeof r.clock!=='string'||!validReminderTime(r.clock)||typeof r.zone!=='string'||typeof r.atMs!=='number'||!Number.isSafeInteger(r.atMs)||
    uniqueWallTimeDate(r.day,r.clock,r.zone)?.getTime()!==r.atMs)return null;
 return {owner:r.owner,windowId:r.windowId,day:r.day,clock:r.clock,zone:r.zone,atMs:r.atMs};
}
/** A tray response is just a navigation request, never proof the window ran. */
export function resolveProtectedReminder(rows:readonly ProtectedTime[],target:ProtectedReminderTarget,owner:string,zone:string,now:Date):ProtectedTime|null{
 if(target.owner!==owner||target.zone!==zone||!Number.isFinite(now.getTime())||target.atMs>now.getTime()+60000||now.getTime()-target.atMs>DAY||
    !parseProtectedReminderTarget({...target,kind:'protected-reminder'}))return null;
 const row=rows.find(r=>r.id===target.windowId);
 return row&&eligible(row)&&occurs(row,target.day)&&protectedClockForDate(row,target.day)===target.clock?row:null;
}
export function diffProtectedReminders(existing:readonly string[],desired:readonly ProtectedReminderItem[]){
 const pending=new Set(existing.filter(id=>id.startsWith('lq-protected:'))),wanted=new Set(desired.map(i=>i.id));
 return {cancel:[...pending].filter(id=>!wanted.has(id)),schedule:desired.filter(i=>!pending.has(i.id))};
}
