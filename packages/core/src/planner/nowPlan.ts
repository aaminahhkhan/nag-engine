import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';
import {activeStudyBlocks,type NamedStudyBlock} from './taskMove';
import {studySessionClock,studyClockNeedsReview} from './studyWeek';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import type {AgendaPlanSnapshot} from './agendaBatchSchedule';
import type {ProjectCard} from './projects';

const minute=60_000,readLife=2*minute;
export type NowPlanEntry={key:string;title:string;type:'task'|'routine'|'study'|'protected'|'private';detail:string;start:string|null;end:string|null};
type TimedEntry={row:NowPlanEntry;start:number;end:number|null};
export type NowPlan={today:string;zone:string;checkedAt:number;validUntil:number;current:NowPlanEntry[];next:NowPlanEntry[];currentCount:number;nextCount:number;nextOverlapsCurrent:boolean;pastOpenTasks:number;untimedTasks:number;untimedStudy:number;needsReview:number;reviewNames:string[];runningFocus:number};
export function nowPlanIntent(message:string):boolean{
 const n=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:what (?:should|can|do) i do (?:right )?now|what am i supposed to (?:be doing|do) (?:right )?now|what do i have (?:right )?now|what(?:'s| is) (?:on my schedule|on my agenda|happening|due) (?:right )?now|what(?:'s| is) next (?:on my (?:agenda|schedule)|today)|(?:show|check|review|open) (?:me )?(?:my )?(?:now (?:and|&) next|current commitments|current schedule))$/.test(n);
}
/** A read-only current-day snapshot, not availability or a suggestion.
 * Raw private reminder times/IDs never appear in the view model. */
export function inspectNowPlan(snapshot:AgendaPlanSnapshot,cards:readonly ProjectCard[],personal:readonly NamedStudyBlock[],now:Date):NowPlan|null{
 const {day,today,zone}=snapshot,server=Date.parse(snapshot.at),local=now.getTime(),at=Math.max(server,local);
 if(day!==today||!validLifeQuestTimezone(zone)||!Number.isFinite(local)||!Number.isFinite(server)||Math.abs(server-local)>readLife||profileDayKey(new Date(at),zone)!==today)return null;
 let validUntil=Math.min(server+readLife,at+readLife),pastOpenTasks=0,untimedTasks=0,untimedStudy=0,needsReview=0,runningFocus=0;
 const timed:TimedEntry[]=[],reviewNames:string[]=[],ids=new Set<string>();
 const flag=(title:string)=>{needsReview++;if(reviewNames.length<3)reviewNames.push(title);};
 const add=(row:NowPlanEntry,start:number,end:number|null)=>{
  if(ids.has(row.key)||!Number.isFinite(start)||end!==null&&(!Number.isFinite(end)||end<=start))return false;
  ids.add(row.key);timed.push({row,start,end});return true;
 };
 for(const row of snapshot.rows){
  const title=row.title,source=row.kind==='routine'?'routine':'task';
  if(row.at===null&&row.clock===null){if(row.day===day&&!row.virtual)untimedTasks++;continue;}
  const start=row.at===null?NaN:Date.parse(row.at),clock= row.clock===null?null:uniqueWallTimeDate(row.day,row.clock,zone);
  if(!Number.isFinite(start)||row.clock!==null&&(!clock||clock.getTime()!==start)){flag(title);continue;}
  const validLength=Number.isInteger(row.minutes)&&row.minutes!>=1&&row.minutes!<=1440,end=validLength?start+row.minutes!*minute:null;
  if(end!==null&&end<=at){if(row.day===day&&!row.virtual)pastOpenTasks++;continue;}
  if(end===null){flag(title);if(start<=at)continue;}
  const detail=row.virtual?'Routine plan · not a saved checkmark':row.kind==='routine'?'Saved routine':'Saved task';
  if(!add({key:'task:'+row.id,title,type:source,detail:detail+(row.locked?' · temporarily locked':'')+(end===null?' · end needs review':''),start:new Date(start).toISOString(),end:end===null?null:new Date(end).toISOString()},start,end))return null;
 }
 const studyBlocks=activeStudyBlocks(cards,new Date(at),zone);
 const studyById=new Map<string,{title:string;topic:string;linked:boolean}>();
 for(const card of cards){
  if(card.archived||card.completed)continue;
  const timer=card.focusSession;
  if(timer&&timer.endAtMs!==null&&Number.isFinite(timer.endAtMs)&&timer.endAtMs>at)runningFocus++;
  if(card.kind!=='exam')continue;
  for(const session of card.studyPlan?.sessions??[]){
   if(session.complete)continue;
   if(session.day===day){
    if(!studySessionClock(session))untimedStudy++;
    else if(studyClockNeedsReview(session,zone))flag(card.title+' · study');
   }
   const key='study:'+card.id+':'+session.id;
   if(studyById.has(key))return null;
   studyById.set(key,{title:card.title,topic:session.topic,linked:session.onAgenda===true});
  }
 }
 let privateOrdinal=0;
 for(const block of [...studyBlocks,...personal]){
  const start=Date.parse(block.starts_at),end=Date.parse(block.ends_at);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return null;
  if(end<=at||start>at&&profileDayKey(new Date(start),zone)!==day)continue;
  const isPrivate=block.domain==='medication',study=studyById.get(block.id);
  if(isPrivate){
   // Only the existence of a private reservation may be presented; no
   // identifying timestamp, title or dose even in accessibility text.
   if(!add({key:'private:'+privateOrdinal++,title:'Private time',type:'private',detail:'Details stay in Private reminders.',start:null,end:null},start,end))return null;
  }else{
   const type=study?'study':'protected';
   const detail=study?'Study · '+study.title+(study.linked?'':' · Card only'):({rest:'Protected rest',food:'Protected meal',hydration:'Protected water',prayer:'Protected prayer break'} as Record<string,string>)[block.domain??'']??'Protected time';
   if(!add({key:'block:'+block.id,title:study?.topic||block.title,type,detail,start:new Date(start).toISOString(),end:new Date(end).toISOString()},start,end))return null;
  }
 }
 const order=(a:TimedEntry,b:TimedEntry)=>a.start-b.start||(a.end??Infinity)-(b.end??Infinity)||a.row.key.localeCompare(b.row.key);
 const current=timed.filter(i=>i.start<=at&&i.end!==null&&at<i.end).sort(order);
 const upcoming=timed.filter(i=>i.start>at&&profileDayKey(new Date(i.start),zone)===day).sort(order),next=upcoming.length?upcoming.filter(i=>i.start===upcoming[0].start):[];
 for(const item of current)validUntil=Math.min(validUntil,item.end!);
 for(const item of next)validUntil=Math.min(validUntil,item.start);
 for(const card of cards)if(!card.completed&&!card.archived&&card.focusSession?.endAtMs&&card.focusSession.endAtMs>at)validUntil=Math.min(validUntil,card.focusSession.endAtMs);
 const nextOverlapsCurrent=!!next.length&&(current.some(i=>i.end!>next[0].start)||cards.some(c=>!c.archived&&!c.completed&&(c.focusSession?.endAtMs??0)>next[0].start));
 return {today,zone,checkedAt:at,validUntil,current:current.slice(0,3).map(i=>i.row),next:next.slice(0,3).map(i=>i.row),currentCount:current.length,nextCount:next.length,nextOverlapsCurrent,pastOpenTasks,untimedTasks,untimedStudy,needsReview,reviewNames,runningFocus};
}
