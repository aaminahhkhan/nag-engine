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
 const start=draft.quietHoursStart.trim(),end=draft.quietHoursEnd.trim();
 if(Boolean(start)!==Boolean(end))return 'Set both quiet-hours start and end, or leave both blank.';
 if(start&&(!validReminderTime(start)||!validReminderTime(end)))return 'Use 24-hour HH:MM for quiet hours.';
 return null;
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
