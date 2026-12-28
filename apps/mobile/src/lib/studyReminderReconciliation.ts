import {computeStudyReminderPlan,profileDayKey,validLifeQuestTimezone,type PlayerCompanionId,type ProjectCard} from '@foundation/core';
import {syncStudyReminders} from './notifications';

export type StudyAlertStatus={tone:'info'|'warning';text:string}|null;
type Snapshot={
 owner:string;cards:ProjectCard[];sourceReady:boolean;calendarReady:boolean;enabled:boolean;categoryEnabled?:boolean;
 timeZone:string;quietStart?:string|null;quietEnd?:string|null;companion?:PlayerCompanionId|null;
 verify:(cards:ProjectCard[])=>Promise<boolean>;
};
/** Used by the actual device adapter, not a second notification scheduler.
 * Missing/changed plans are not an empty success: remove only pending study
 * notifications, keep user-authored preferences, and retry on verified input. */
export async function reconcileCheckedStudyAlerts(snapshot:Snapshot,now:Date,isCurrent:()=>boolean):Promise<StudyAlertStatus>{
 if(!isCurrent())return null;
 const eligible=snapshot.sourceReady&&snapshot.calendarReady&&validLifeQuestTimezone(snapshot.timeZone);
 let verified=false;
 if(eligible){try{verified=await snapshot.verify(snapshot.cards);}catch{/* fail closed */}}
 if(!isCurrent())return null;
 if(!verified){
  const result=await syncStudyReminders([],isCurrent);
  if(!isCurrent())return null;
  return result==='error'?{tone:'warning',text:'Could not pause old study alerts. Reopen LifeQuest to retry.'}:
   {tone:'warning',text:'Study phone alerts paused until your saved plan and calendar are verified.'};
 }
 const enabled=snapshot.enabled&&snapshot.categoryEnabled!==false;
 const plan=computeStudyReminderPlan(snapshot.cards,snapshot.owner,now,{...snapshot,enabled});
 const result=await syncStudyReminders(plan.items,isCurrent);
 if(!isCurrent())return null;
 if(result==='error')return {tone:'warning',text:'Could not update study phone alerts. Your plan is saved. Reopen LifeQuest to retry.'};
 if(result==='permission')return {tone:'warning',text:'Study times are saved. Allow LifeQuest notifications in phone settings to receive alerts.'};
 if(!enabled&&hasSavedStudyAlerts(snapshot.cards,now,snapshot.timeZone))return {tone:'info',text:snapshot.categoryEnabled===false?'Study phone alerts are paused on this device.':'Study alert preferences are saved. X reminders are off in Settings.'};
 if(plan.quietCount>0)return {tone:'warning',text:'A study reminder falls in quiet hours. Choose a different time for an alert.'};
 return null;
}
export function hasSavedStudyAlerts(cards:readonly ProjectCard[],now:Date,zone:string):boolean{
 const day=profileDayKey(now,zone);
 return !!day&&cards.some(card=>card.kind==='exam'&&!card.archived&&!card.completed&&card.studyPlan?.sessions.some(s=>!s.complete&&!!s.reminderTime&&s.day>=day));
}
export function browserStudyAlertStatus(cards:readonly ProjectCard[],ready:boolean,now:Date,zone:string):StudyAlertStatus{
 return ready&&hasSavedStudyAlerts(cards,now,zone)?{tone:'info',text:'Phone alerts require the installed app. Your study alert preferences are saved.'}:null;
}
