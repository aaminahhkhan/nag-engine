import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {validProjectDate,type ProjectCard} from '../planner/projects';
import {studySessionClock,studyClockNeedsReview,type StudySession} from '../planner/studyWeek';
import {computeStudyReminderPlan,studyReminderDate,uniqueWallTimeDate,validReminderTime} from './studyReminders';

export type StudyReminderRequest={topic:string;exam?:string;day?:string};
export type ChatStudyReminderRead={kind:'clarify'}|{kind:'review';request:StudyReminderRequest};
export type StudyReminderReadSource={owner:string;day:string;zone:string;accountEnabled:boolean;deviceAlert:boolean|null;quietStart:string|null;quietEnd:string|null};
export type StudyReminderPhoneStatus={kind:'browser'|'unknown'|'permission-needed'|'permission-blocked'|'limited-ios'}|{kind:'allowed';channel:'available'|'blocked'|'unknown'|null;timing:'exact'|'approximate'|'unknown'|null};
export type StudyReminderChoice={cardId:string;exam:string;session:StudySession;ordinal:number};
export type StudyReminderDiagnosis={title:string;exam:string;day:string;zone:string;minutes:number;linked:boolean;clock:string;plan:string;settings:string;phone:string;attention:boolean;note:string};
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const bounded=(s:string)=>!!s&&s.length<=120&&!/[\r\n;|\u0000"]/u.test(s)&&!/\b(?:and then|and (?:add|create|cancel|delete|move|remind|mark|complete|enable|disable|turn))\b/i.test(s);
const offset=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const normalize=(s:string)=>s.trim().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/^(?:x,? |please )/i,'').replace(/ please$/i,'');
/** The study scope is explicit. A task/"medicine" reminder query must retain
 * its existing domain, and "remind me to study" remains a creation request. */
export function chatStudyReminderRead(message:string,today:string):ChatStudyReminderRead|null{
 const raw=normalize(message);
 const match=/^(?:(?:(?:check|show|review)(?: me)? (?:the |my )?study reminder (?:for|about))|(?:(?:why (?:didn't|did not|don't|do not) (?:you remind me|i get (?:an? |my )?(?:reminder|notification|alert))|why (?:no|was there no) (?:reminder|notification|alert)|will you remind me|(?:check|review|show)(?: me)? (?:the |my )?reminder) (?:about|for) (?:my |the )?study (?:session|block|topic)))(?:\s+([\s\S]*))?$/i.exec(raw);
 if(!match)return null;
 if(!validProjectDate(today)||!match[1]||/[;\r\n]/.test(match[1]))return {kind:'clarify'};
 const fields=match[1].trim().split('|').map(s=>s.trim());if(fields.length>3)return {kind:'clarify'};
 let topic=fields[0],exam=fields[1],dayText=fields[2];
 if(fields.length===1){const dated=/^(.*?)(?:(?:\s+on\s+|\s+)(today|tomorrow|yesterday)|\s+on\s+(\d{4}-\d{2}-\d{2}))$/i.exec(topic);if(dated){topic=dated[1].trim();dayText=dated[2]??dated[3];}}
 if(topic.startsWith('"')&&topic.endsWith('"'))topic=topic.slice(1,-1).trim();
 if(!bounded(topic)||fields.length>=2&&!bounded(exam)||fields.length>=3&&!dayText)return {kind:'clarify'};
 const when=dayText?.toLowerCase(),day=when==='today'?today:when==='tomorrow'?offset(today,1):when==='yesterday'?offset(today,-1):when;
 if(day!==undefined&&!validProjectDate(day))return {kind:'clarify'};
 return {kind:'review',request:{topic,...(exam?{exam}:{}),...(day?{day}:{})}};
}
export function studyReminderRangeCurrent(request:StudyReminderRequest,today:string):boolean{
 return validProjectDate(today)&&(!request.day||validProjectDate(request.day)&&request.day>=today&&request.day<=offset(today,365));
}
/** Rows name real current/future study records (including already completed
 * today and unlinked reminders). Never reclassify a same-name Agenda task. */
export function studyReminderChoices(cards:readonly ProjectCard[],request:StudyReminderRequest,today:string):StudyReminderChoice[]|null{
 if(!studyReminderRangeCurrent(request,today)||!bounded(request.topic)||request.exam!==undefined&&!bounded(request.exam))return null;
 const max=offset(today,365),count=new Map<string,number>();for(const c of cards)count.set(c.id,(count.get(c.id)??0)+1);
 const all:Omit<StudyReminderChoice,'ordinal'>[]=[];
 for(const c of cards){
  if(c.kind!=='exam'||c.completed||c.archived||request.exam&&key(c.title)!==key(request.exam))continue;
  const sessions=c.studyPlan?.sessions??[];
  const sessionCounts=new Map<string,number>();for(const s of sessions)sessionCounts.set(s.id,(sessionCounts.get(s.id)??0)+1);
  for(const s of sessions){
   if(key(s.topic||c.title)!==key(request.topic)||request.day&&request.day!==s.day||s.day<today||s.day>max)continue;
   if(!c.id||count.get(c.id)!==1||!s.id||sessionCounts.get(s.id)!==1||!validProjectDate(s.day)||typeof s.complete!=='boolean'||!Number.isInteger(s.minutes)||s.minutes<1||s.minutes>1440)return null;
   all.push({cardId:c.id,exam:c.title,session:s});
  }
 }
 return all.sort((a,b)=>a.session.day.localeCompare(b.session.day)||a.exam.localeCompare(b.exam)||(studySessionClock(a.session)??'99:99').localeCompare(studySessionClock(b.session)??'99:99')||a.cardId.localeCompare(b.cardId)||a.session.id.localeCompare(b.session.id)).map((c,i)=>({...c,ordinal:i+1}));
}
export function validStudyReminderReadSource(source:StudyReminderReadSource|undefined,owner:string,today:string,zone:string,now:Date):source is StudyReminderReadSource{
 return !!source&&!!owner&&validLifeQuestTimezone(zone)&&source.owner===owner&&source.day===today&&source.zone===zone&&validProjectDate(today)&&profileDayKey(now,zone)===today&&typeof source.accountEnabled==='boolean'&&[true,false,null].includes(source.deviceAlert)&&
 ((source.quietStart===null&&source.quietEnd===null)||!!source.quietStart&&!!source.quietEnd&&validReminderTime(source.quietStart)&&validReminderTime(source.quietEnd));
}
function phoneCopy(phone:StudyReminderPhoneStatus):{text:string;attention:boolean}{
 if(phone.kind==='browser')return {text:'This browser cannot deliver phone alerts. Check the installed app.',attention:false};
 if(phone.kind==='permission-needed')return {text:'Phone notification permission is not granted at this check.',attention:true};
 if(phone.kind==='permission-blocked')return {text:'Phone notifications are blocked in system settings at this check.',attention:true};
 if(phone.kind==='limited-ios')return {text:'Phone permission is limited at this check; banners or sounds may be disabled.',attention:true};
 if(phone.kind==='allowed'){
  if(phone.channel==='blocked')return {text:'The shared task/study/care phone channel is blocked at this check.',attention:true};
  if(phone.channel==='unknown')return {text:'Phone permission is allowed, but the shared study channel could not be verified.',attention:true};
  const timing=phone.timing==='approximate'?' Android alarms may be delayed.':phone.timing==='unknown'?' Exact alarm timing could not be verified.':'';
  return {text:'Phone permission '+(phone.channel==='available'?'and the shared study channel are allowed':'is allowed')+' at this check.'+timing,attention:phone.timing==='approximate'||phone.timing==='unknown'};
 }
 return {text:'Current phone permission could not be verified.',attention:true};
}
/** Diagnose from the actual shared study scheduler, not a second quiet-hour
 * policy or an inferred delivery log. The exact current choice is required. */
export function diagnoseStudyReminder(cards:readonly ProjectCard[],request:StudyReminderRequest,choice:StudyReminderChoice,source:StudyReminderReadSource|undefined,phone:StudyReminderPhoneStatus,scope:{owner:string;today:string;zone:string;now:Date}):StudyReminderDiagnosis|null{
 const {owner,today,zone,now}=scope;
 if(!validStudyReminderReadSource(source,owner,today,zone,now))return null;
 const choices=studyReminderChoices(cards,request,today);
 const selected=choices?.find(c=>c.cardId===choice.cardId&&c.session.id===choice.session.id&&JSON.stringify(c)===JSON.stringify(choice));
 const card=cards.find(c=>c.id===choice.cardId);if(!selected||!card)return null;
 const s=selected.session,clock=studySessionClock(s),phoneRead=phoneCopy(phone);
 const settings=!source.accountEnabled?'Saved X reminders are off.':source.deviceAlert===null?'Study phone-alert preference is unverified on this device.':source.deviceAlert===false?'Study phone alerts are paused on this device.':'Saved X reminders and this device’s study-alert category are on.';
 const result:StudyReminderDiagnosis={title:s.topic||card.title,exam:card.title,day:s.day,zone,minutes:s.minutes,linked:s.onAgenda===true,clock:clock?'Saved study clock: '+clock:'No saved study clock',plan:'',settings,phone:phoneRead.text,attention:phoneRead.attention,note:'Current saved plan and phone settings only, not proof of registration or delivery. Nothing was changed.'};
 const describe=(plan:string,attention=false)=>({...result,plan,attention:attention||result.attention});
 if(s.complete)return describe('This study block is marked studied. It has no new study alert to plan.');
 if(studyClockNeedsReview(s,zone))return describe('The saved clock needs review (invalid, repeated or inconsistent). No verified reminder time.',true);
 if(!s.reminderTime)return describe(clock?'A study clock is saved, but no study reminder was chosen.':'No reminder time was chosen for this untimed study block.');
 const at=(s.plannedTime?uniqueWallTimeDate:studyReminderDate)(s.day,s.reminderTime,zone);
 if(!at)return describe('The saved study reminder time cannot be verified.',true);
 const legacy=!s.plannedTime&&!uniqueWallTimeDate(s.day,s.reminderTime,zone);
 const label=new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);
 const alarm='Saved reminder: '+label+(legacy?' (legacy repeated clock uses the earlier instant).':'.');
 if(at<=now)return describe(alarm+' This time has passed. I can’t tell whether it appeared then.');
 const plan=computeStudyReminderPlan([{...card,studyPlan:{...card.studyPlan!,sessions:[s]}}],owner,now,{enabled:source.accountEnabled&&source.deviceAlert===true,timeZone:zone,quietStart:source.quietStart,quietEnd:source.quietEnd});
 if(!source.accountEnabled)return describe(alarm+' Not planned because saved X reminders are off.',true);
 if(source.deviceAlert===null)return describe(alarm+' Cannot confirm a plan while the device study-alert preference is unverified.',true);
 if(source.deviceAlert===false)return describe(alarm+' Not planned while study phone alerts are paused on this device.',true);
 if(plan.quietCount===1)return describe(alarm+' Falls in current quiet hours; no study alert is planned.',true);
 if(plan.items.length===1&&+plan.items[0].at===+at)return describe(alarm+' Planned by the saved settings.');
 return describe(alarm+' Not a verified study reminder candidate.',true);
}
