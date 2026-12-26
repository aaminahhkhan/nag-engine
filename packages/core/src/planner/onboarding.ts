import {validReminderTime} from '../notifications/studyReminders';
export type OnboardingDraft={
  version:1; step:0|1|2|3; displayName:string; gender:'female'|'male'|'unset';
  prayersEnabled:boolean|null; timezone:string; nagsEnabled:boolean;
  quietHoursStart:string; quietHoursEnd:string;
};
export function validLifeQuestTimezone(value:string):boolean {
 if(!value||value.length>100)return false;
 try{new Intl.DateTimeFormat('en',{timeZone:value}).format(new Date(0));return true;}catch{return false;}
}
export function validateOnboardingPreferences(draft:Pick<OnboardingDraft,'timezone'|'quietHoursStart'|'quietHoursEnd'>):string|null{
 if(!validLifeQuestTimezone(draft.timezone.trim()))return 'Enter a valid time zone, for example Asia/Karachi or UTC.';
 return reviewQuietHours(draft.quietHoursStart,draft.quietHoursEnd).error;
}
export type QuietHoursReview =
 | {kind:'off';error:null;summary:string}
 | {kind:'invalid';error:string;summary:string}
 | {kind:'window';error:null;summary:string;minutes:number;overnight:boolean};
/** Equal clocks represent an empty interval in the delivery scheduler.
 * Do not call that quiet time or silently reinterpret it as all-day silence. */
export function reviewQuietHours(rawStart:string,rawEnd:string):QuietHoursReview {
 const start=rawStart.trim(),end=rawEnd.trim();
 if(!start&&!end)return {kind:'off',error:null,summary:'Quiet hours off'};
 if(!start||!end)return {kind:'invalid',error:'Set both quiet-hours start and end, or leave both blank.',summary:'Quiet hours need review'};
 if(!validReminderTime(start)||!validReminderTime(end))return {kind:'invalid',error:'Quiet hours must be in 24-hour HH:MM format (e.g. 22:00 and 07:00).',summary:'Quiet hours need review'};
 if(start===end)return {kind:'invalid',error:'Quiet hours need different start and end times. Identical times do not silence reminders.',summary:'No quiet time · identical clocks'};
 const minutesOf=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3,5));
 const a=minutesOf(start),b=minutesOf(end),overnight=a>b;
 const minutes=(b-a+1440)%1440;
 const duration=[Math.floor(minutes/60)?Math.floor(minutes/60)+'h':'',minutes%60?minutes%60+'m':''].filter(Boolean).join(' ');
 return {kind:'window',error:null,summary:duration+' quiet time'+(overnight?' · overnight':' · same day'),minutes,overnight};
}
/** Reject damaged drafts without erasing the stored bytes. Invalid in-progress
 * timezone/time text is preserved so it can be corrected before final save. */
export function decodeOnboardingDraft(raw:string|null):OnboardingDraft|null{
 if(raw===null)return null;
 const v:unknown=JSON.parse(raw);
 if(!v||typeof v!=='object')throw new Error('Invalid onboarding draft');
 const r=v as Record<string,unknown>;
 if(r.version!==1||![0,1,2,3].includes(r.step as number)||typeof r.displayName!=='string'||r.displayName.length>40||
    !['female','male','unset'].includes(r.gender as string)||
    (r.prayersEnabled!==null&&typeof r.prayersEnabled!=='boolean')||
    (r.step===3&&r.prayersEnabled===null)||
    typeof r.timezone!=='string'||r.timezone.length>100||typeof r.nagsEnabled!=='boolean'||
    typeof r.quietHoursStart!=='string'||r.quietHoursStart.length>5||
    typeof r.quietHoursEnd!=='string'||r.quietHoursEnd.length>5)throw new Error('Invalid onboarding draft');
 return {version:1,step:r.step as OnboardingDraft['step'],displayName:r.displayName,gender:r.gender as OnboardingDraft['gender'],
   prayersEnabled:r.prayersEnabled as boolean|null,timezone:r.timezone,nagsEnabled:r.nagsEnabled,
   quietHoursStart:r.quietHoursStart,quietHoursEnd:r.quietHoursEnd};
}
