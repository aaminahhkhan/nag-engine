import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import type {ProjectCard} from '../planner/projects';
import {studySessionClock,updateStudySession,validateStudySession,type StudySession} from '../planner/studyWeek';
import {chatStudyReminderRead,studyReminderChoices,studyReminderRangeCurrent,type StudyReminderChoice,type StudyReminderRequest} from './chatStudyReminderRead';
import {uniqueWallTimeDate,validReminderTime} from './studyReminders';

export type StudyReminderEditProposal={action:'review'}|{action:'enable'}|{action:'set';time:string}|{action:'disable'};
export type StudyReminderEditRequest={request:StudyReminderRequest;proposal:StudyReminderEditProposal};
export type ChatStudyReminderEdit={kind:'clarify'}|{kind:'review';edit:StudyReminderEditRequest};
export type StudyReminderClockPatch={plannedTime:string|null;reminderTime:string|null};

/** Only explicitly named saved study reminders are eligible. The same exact
 * topic/exam/date reader is used for diagnosis and editing. */
export function chatStudyReminderEdit(message:string,today:string):ChatStudyReminderEdit|null{
 const raw=message.trim().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/^(?:x,? |please )/i,'').replace(/ please$/i,'');
 const m=/^(edit|change|move|set|enable|turn on|disable|turn off|cancel)(?: the| my)? (?:study reminder (?:for|about)|reminder (?:for|about) (?:my |the )?study (?:session|block|topic))(?:\s+([\s\S]*))?$/i.exec(raw);
 if(!m)return null;
 const verb=m[1].toLowerCase();let named=m[2]?.trim()??'';
 if(!named||/[;\r\n]/.test(named))return {kind:'clarify'};
 const off=['disable','turn off','cancel'].includes(verb);
 const timed=/^(.*?)\s+(?:to|at)\s+(\d{1,2}:\d{2})$/i.exec(named);
 let proposal:StudyReminderEditProposal=off?{action:'disable'}:['set','enable','turn on'].includes(verb)?{action:'enable'}:{action:'review'};
 if(timed){
  if(off||!/^(edit|change|move|set|enable|turn on)$/.test(verb))return {kind:'clarify'};
  const time=timed[2].padStart(5,'0');
  if(!validReminderTime(time))return {kind:'clarify'};
  named=timed[1].trim();proposal={action:'set',time};
 }else if(/\s+(?:to|at)\s+(?:\d|morning\b|evening\b|noon\b|midnight\b)/i.test(named))return {kind:'clarify'};
 const parsed=chatStudyReminderRead('Check study reminder for '+named,today);
 if(!parsed||parsed.kind!=='review')return {kind:'clarify'};
 return {kind:'review',edit:{request:parsed.request,proposal}};
}

/** A reminder is opt-in at the study start, not a second independent clock.
 * Turning it off retains the saved start even if today's time has elapsed.
 * A legacy repeated/invalid clock cannot be silently converted or erased. */
export function studyReminderEditPatch(session:StudySession,enabled:boolean,time:string,today:string,zone:string,now:Date):{patch:StudyReminderClockPatch}|{error:string}{
 if(session.complete||session.day<today||!validLifeQuestTimezone(zone)||profileDayKey(now,zone)!==today)return {error:'This study block is completed, past or no longer on the verified calendar.'};
 const old=studySessionClock(session);
 if(!enabled){
  if(!session.reminderTime)return {error:'No saved study reminder is enabled for this block.'};
  if(!old||!uniqueWallTimeDate(session.day,old,zone)||session.plannedTime&&session.reminderTime!==session.plannedTime)return {error:'The saved study clock needs review in Cards before the alert can be removed without losing its time.'};
  return {patch:{plannedTime:old,reminderTime:null}};
 }
 const clean=time.trim(),at=uniqueWallTimeDate(session.day,clean,zone);
 if(!at||at<=now)return {error:'Choose a valid future study start time that occurs once in your profile time zone.'};
 if(session.reminderTime===clean&&(!session.plannedTime||session.plannedTime===clean))return {error:'That study reminder is already saved.'};
 return {patch:{plannedTime:clean,reminderTime:clean}};
}

export function applyStudyReminderEdit(cards:ProjectCard[],request:StudyReminderRequest,expected:StudyReminderChoice,change:{enabled:boolean;time:string},today:string,zone:string,now:Date):{cards:ProjectCard[];patch:StudyReminderClockPatch}|{error:string}{
 if(!studyReminderRangeCurrent(request,today))return {error:'Choose a current or upcoming study block.'};
 const choice=studyReminderChoices(cards,request,today)?.find(c=>c.cardId===expected.cardId&&c.session.id===expected.session.id&&JSON.stringify(c)===JSON.stringify(expected));
 const card=cards.find(c=>c.id===expected.cardId);
 if(!choice||!card)return {error:'The exact saved study block changed. Close and ask again.'};
 const valid=validateStudySession(choice.session.day,String(choice.session.minutes),today,card.dueDate);
 if('error' in valid)return valid;
 const result=studyReminderEditPatch(choice.session,change.enabled,change.time,today,zone,now);
 if('error'in result)return result;
 const next=updateStudySession(cards,{cardId:choice.cardId,sessionId:choice.session.id},{kind:'reminder',fields:result.patch},today,zone);
 return next===cards?{error:'The saved reminder is no longer editable. Reload Cards before trying again.'}:{cards:next,patch:result.patch};
}
