import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';
import {studySlotDay,type StudySlotWindow} from './studySlots';
import type {MixedDayPriority} from './mixedDayPlan';

export type MixedPlanningWindow={id:string;owner:string;createdDay:string;day:string;zone:string;start:string;end:string;rest:number;first:MixedDayPriority};
export type MixedPlanningWindowInput=Pick<MixedPlanningWindow,'owner'|'day'|'zone'|'start'|'end'|'rest'>;
export type MixedPlanningWindowScope={owner:string;today:string;zone:string;now:Date};
export const MAX_MIXED_PLANNING_WINDOWS=7;
const minute=60000;
const idValid=(id:unknown)=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(id);
const clockMinutes=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3,5));
const exactFields=['id','owner','createdDay','day','zone','start','end','rest','first'].sort().join(',');
/** Store only the authored availability. Never persist hypothetical work,
 * private commitments, receipt results, device alarms or a completion claim. */
export function validMixedPlanningWindow(raw:unknown,owner:string):raw is MixedPlanningWindow{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).sort().join(',')!==exactFields)return false;
 const w=raw as MixedPlanningWindow;
 if(!idValid(w.id)||!idValid(w.owner)||w.owner!==owner||typeof w.createdDay!=='string'||!validProjectDate(w.createdDay)||
   typeof w.day!=='string'||!validProjectDate(w.day)||w.day<w.createdDay||w.day>(studySlotDay(w.createdDay,6)??'')||
   typeof w.zone!=='string'||!validLifeQuestTimezone(w.zone)||typeof w.start!=='string'||!validReminderTime(w.start)||
   typeof w.end!=='string'||!validReminderTime(w.end)||!Number.isInteger(w.rest)||w.rest<0||w.rest>120||
   (w.first!=='study'&&w.first!=='tasks'))return false;
 const start=uniqueWallTimeDate(w.day,w.start,w.zone),end=uniqueWallTimeDate(w.day,w.end,w.zone);
 return !!start&&!!end&&end.getTime()-start.getTime()===(clockMinutes(w.end)-clockMinutes(w.start))*minute&&start.getTime()+w.rest*minute<end.getTime();
}
const sameWindow=(a:MixedPlanningWindow,b:MixedPlanningWindowInput)=>a.owner===b.owner&&a.day===b.day&&a.zone===b.zone&&a.start===b.start&&a.end===b.end&&a.rest===b.rest;
export function validMixedPlanningWindows(rows:unknown,owner:string):rows is MixedPlanningWindow[]{
 return Array.isArray(rows)&&rows.length<=MAX_MIXED_PLANNING_WINDOWS&&rows.every(w=>validMixedPlanningWindow(w,owner))&&new Set(rows.map(w=>w.id)).size===rows.length&&rows.every((w,i)=>!rows.slice(0,i).some(other=>sameWindow(other,w)));
}
export function decodeMixedPlanningWindows(raw:string|null,owner:string):MixedPlanningWindow[]{
 if(raw===null)return [];
 const value=JSON.parse(raw);
 if(!value||typeof value!=='object'||value.version!==1||Object.keys(value).sort().join(',')!=='version,windows'||!validMixedPlanningWindows(value.windows,owner))throw Error('Unreadable planning windows');
 return value.windows;
}
export function makeMixedPlanningWindow(input:MixedPlanningWindowInput,first:MixedDayPriority,id:string,scope:MixedPlanningWindowScope):MixedPlanningWindow|null{
 const result={id,owner:input.owner,createdDay:scope.today,day:input.day,zone:input.zone,start:input.start,end:input.end,rest:input.rest,first};
 return validMixedPlanningWindow(result,scope.owner)&&mixedPlanningWindowStatus(result,scope)==='available'?result:null;
}
export type MixedPlanningWindowStatus='available'|'started'|'expired'|'calendar-changed'|'invalid';
export function mixedPlanningWindowStatus(window:MixedPlanningWindow,scope:MixedPlanningWindowScope):MixedPlanningWindowStatus{
 if(!validMixedPlanningWindow(window,scope.owner)||!Number.isFinite(scope.now.getTime())||!validProjectDate(scope.today))return 'invalid';
 if(window.zone!==scope.zone||profileDayKey(scope.now,scope.zone)!==scope.today||scope.today<window.createdDay)return 'calendar-changed';
 if(window.day<scope.today)return 'expired';
 if(window.day>(studySlotDay(scope.today,6)??''))return 'calendar-changed';
 const start=uniqueWallTimeDate(window.day,window.start,window.zone),end=uniqueWallTimeDate(window.day,window.end,window.zone);
 if(start&&start.getTime()>=scope.now.getTime()+minute)return 'available';
 return end&&end.getTime()>scope.now.getTime()+minute?'started':'expired';
}
/** Existing exact windows are idempotent. A new priority is the only editable
 * field on a matching window and does not create a duplicate. */
export function keepMixedPlanningWindow(rows:readonly MixedPlanningWindow[],input:MixedPlanningWindow,owner:string):MixedPlanningWindow[]|null{
 if(!validMixedPlanningWindows(rows,owner)||!validMixedPlanningWindow(input,owner))return null;
 const old=rows.find(r=>sameWindow(r,input));
 if(old)return rows.map(r=>r.id===old.id?{...r,first:input.first}:r);
 if(rows.length>=MAX_MIXED_PLANNING_WINDOWS||rows.some(r=>r.id===input.id))return null;
 return [...rows,input].sort((a,b)=>a.day.localeCompare(b.day)||a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
}
/** Compose all selected dates first, so a full store, invalid window or
 * duplicate input cannot leave a partially kept week. No schedule is stored. */
export function keepMixedPlanningWindows(rows:readonly MixedPlanningWindow[],inputs:readonly MixedPlanningWindow[],owner:string):MixedPlanningWindow[]|null{
 if(!validMixedPlanningWindows(rows,owner)||!inputs.length||inputs.length>MAX_MIXED_PLANNING_WINDOWS||
    new Set(inputs.map(w=>w.day)).size!==inputs.length||new Set(inputs.map(w=>w.id)).size!==inputs.length)return null;
 let next=[...rows];
 for(const input of inputs){const kept=keepMixedPlanningWindow(next,input,owner);if(!kept)return null;next=kept;}
 return next;
}
/** Reopen a study preview only, with the original rest and a buffer around
 * actually saved task times. The normal study allocator revalidates sources. */
export function mixedPlanningStudyWindow(window:MixedPlanningWindow,scope:MixedPlanningWindowScope):StudySlotWindow|null{
 if(mixedPlanningWindowStatus(window,scope)!=='available')return null;
 const start=uniqueWallTimeDate(window.day,window.start,window.zone)!;
 const afterRest=new Date(start.getTime()+window.rest*minute);
 const startClock=new Intl.DateTimeFormat('en-GB',{timeZone:window.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(afterRest);
 const offset=Array.from({length:7},(_,n)=>studySlotDay(scope.today,n)).indexOf(window.day);
 if(offset<0||uniqueWallTimeDate(window.day,startClock,window.zone)?.getTime()!==afterRest.getTime())return null;
 return {start:startClock,end:window.end,dayOffset:offset as 0|1|2|3|4|5|6,taskBufferMinutes:5};
}
