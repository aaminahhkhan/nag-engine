import {profileDayKey} from '../clock/profileDay';
import type {NamedStudyBlock} from '../planner/taskMove';
import {agendaTimeline,type TimelineEntry} from '../planner/agendaTimeline';
import {protectedTimelineOccurrences,protectedLabels,type ProtectedTime} from '../planner/protectedTime';
import {validProjectDate,type ProjectCard} from '../planner/projects';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {studySessionClock} from '../planner/studyWeek';
import {studyReminderDate,uniqueWallTimeDate} from '../notifications/studyReminders';

export type HomeSchedulePreview =
  | {kind:'unverified'|'empty'}
  | {kind:'active'|'upcoming';label:string;title?:string;clock?:string;overlaps:number};

// Private reminders intentionally carry no identifier or clock into Home navigation.
export type HomePublicWindowTarget={source:'study'|'personal';id:string;start:string;end:string};
export type HomeWindowTarget=HomePublicWindowTarget|{source:'private'};
export type HomeScheduleSelection={preview:HomeSchedulePreview;target:HomeWindowTarget|null};
const withoutTarget=(kind:'unverified'|'empty'):HomeScheduleSelection=>({preview:{kind},target:null});

/** Read-only snapshot of the current/next saved study or protected window.
 * This is not a work suggestion or a claim that other times are free.
 * Protected titles and private reminder details never surface on Home. */
export function homeSchedulePreview(
  study:readonly NamedStudyBlock[],personal:readonly NamedStudyBlock[],
  now:Date,zone:string,ready:boolean,
):HomeSchedulePreview{
  return homeScheduleSelection(study,personal,now,zone,ready).preview;
}

export function homeScheduleSelection(
  study:readonly NamedStudyBlock[],personal:readonly NamedStudyBlock[],now:Date,zone:string,ready:boolean,
  protectedTimes:readonly ProtectedTime[]=[],
):HomeScheduleSelection{
  if(!ready||!Number.isFinite(now.getTime()))return withoutTarget('unverified');
  let formatter:Intl.DateTimeFormat;
  try{formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});}catch{return withoutTarget('unverified');}
  const day=profileDayKey(now,zone);if(!day)return withoutTarget('unverified');
  const at=now.getTime();
  const items=[...study.map(block=>({block,study:true})),...personal.map(block=>({block,study:false}))].map(item=>({...item,start:Date.parse(item.block.starts_at),end:Date.parse(item.block.ends_at)}));
  if(items.some(item=>!Number.isFinite(item.start)||!Number.isFinite(item.end)||item.end<=item.start))return withoutTarget('unverified');
  const valid=items.filter(item=>item.end>at).sort((a,b)=>a.start-b.start||a.end-b.end||a.block.id.localeCompare(b.block.id));
  const active=valid.filter(item=>item.start<=at);
  // Private reminder points still block a suggestion but are never displayed
  // with identifying labels or their times on the Home surface.
  const publicActive=active.filter(item=>item.study||item.block.domain!=='medication');
  const next=valid.find(item=>item.start>at&&profileDayKey(new Date(item.start),zone)===day&&(item.study||item.block.domain!=='medication'));
  const item=publicActive[0]??active[0]??next;
  if(!item)return withoutTarget('empty');
  if(!item.study&&item.block.domain==='medication')return {preview:{kind:'active',label:'Private time',overlaps:0},target:{source:'private'}};
  let label=item.study?'Study':({food:'Meal',rest:'Rest',hydration:'Water',prayer:'Prayer break',personal:'Protected time'} as const)[item.block.domain as 'food'|'rest'|'hydration'|'prayer'|'personal']??'Protected time';
  const startDay=profileDayKey(new Date(item.start),zone),endDay=profileDayKey(new Date(item.end),zone);
  const clock=(startDay===day?formatter.format(item.start):'From yesterday')+' – '+formatter.format(item.end)+(endDay!==day?' (next day)':'');
  const target:HomePublicWindowTarget={source:item.study?'study':'personal',id:item.block.id,start:item.block.starts_at,end:item.block.ends_at};
  // Only expose fixed category words, never the authored protected title.
  if(!item.study&&item.block.domain==='personal'){
    const occurrence=selectedProtectedOccurrence(target,protectedTimes,day,zone);
    if(occurrence)label=protectedLabels[occurrence.entry.kind];
  }
  return {preview:{kind:active.length?'active':'upcoming',label,...(item.study?{title:item.block.title}:{}),clock,overlaps:Math.max(0,publicActive.length-1)},target};
}


function selectedProtectedOccurrence(target:HomePublicWindowTarget,rows:readonly ProtectedTime[],day:string,zone:string){
  const matches=protectedTimelineOccurrences(rows,day,zone).filter(({entry,date,startsAt,endsAt})=>
    'protected:'+entry.id+':'+date===target.id&&startsAt===target.start&&endsAt===target.end);
  return matches.length===1?matches[0]:null;
}

/** Resolve only the previously selected source and actual absolute interval
 * using the ordinary Timeline projection. The previous-day study record
 * and ongoing protected slice retain their original date semantics. */
export function homeWindowTimelineEntry(target:HomePublicWindowTarget,cards:readonly ProjectCard[],protectedTimes:readonly ProtectedTime[],day:string,zone:string):TimelineEntry|null{
  if(!validProjectDate(day)||!validLifeQuestTimezone(zone)||!Number.isFinite(Date.parse(target.start))||!Number.isFinite(Date.parse(target.end))||Date.parse(target.end)<=Date.parse(target.start))return null;
  if(target.source==='personal'){
    const occurrence=selectedProtectedOccurrence(target,protectedTimes,day,zone);
    if(!occurrence||protectedTimes.filter(row=>row.id===occurrence.entry.id).length!==1)return null;
    const base='personal:'+occurrence.entry.id+':'+occurrence.date;
    const startDay=profileDayKey(target.start,zone);
    const key=startDay===day?base:base+':on:'+day;
    // A future start must be today; a carryover must have a real today slice.
    return agendaTimeline([],[],[],day,zone,[occurrence.entry]).find(row=>row.key===key&&row.day===day)??null;
  }
  const matches=cards.flatMap(card=>card.kind==='exam'&&!card.completed&&!card.archived?(card.studyPlan?.sessions??[])
    .filter(session=>'study:'+card.id+':'+session.id===target.id).map(session=>({card,session})):[]);
  if(matches.length!==1)return null;
  const {card,session}=matches[0],clock=studySessionClock(session);
  if(!clock||cards.filter(row=>row.id===card.id).length!==1||!Number.isInteger(session.minutes)||session.minutes<1||session.minutes>240)return null;
  const start=(session.plannedTime?uniqueWallTimeDate:studyReminderDate)(session.day,clock,zone);
  if(!start||start.toISOString()!==target.start||new Date(start.getTime()+session.minutes*60000).toISOString()!==target.end)return null;
  const last=profileDayKey(new Date(Date.parse(target.end)-1),zone);
  if(session.day>day||!last||last<day)return null;
  return agendaTimeline([],[card],[],session.day,zone,[],[],true)
    .find(row=>row.source==='study'&&row.studyRef?.cardId===card.id&&row.studyRef?.sessionId===session.id&&!row.clockNeedsReview)??null;
}

export function sameHomeWindowTarget(a:HomeWindowTarget|null,b:HomeWindowTarget):boolean{
  return !!a&&a.source===b.source&&(a.source==='private'||(b.source!=='private'&&a.id===b.id&&a.start===b.start&&a.end===b.end));
}

/** A normal study check/undo may change only status while this view stays open. */
export function sameHomeWindowEntry(before:TimelineEntry,after:TimelineEntry|null):boolean{
  return !!after&&JSON.stringify({...before,status:after.status})===JSON.stringify(after);
}
