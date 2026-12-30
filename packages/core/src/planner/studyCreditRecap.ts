import {validProjectDate,formatProjectDate,type ProjectCard} from './projects';
import {studyWeekBounds} from './studyWeek';
import {progressHistoryDays,type ProgressWindow} from './progressHistory';

export type StudyCreditRead={kind:'range';start:string;end:string}|{kind:'clarify'};

/** A bounded read-only question about saved study, never an instruction to
 * mark a session, schedule work, or give a retrospective study estimate. */
export function studyCreditRead(message:string,today:string):StudyCreditRead|null{
 const text=message.trim().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const match=/^(?:(?:please )?(?:show|tell|review) (?:me )?(?:about )?(?:my |the )?(?:saved )?study (?:progress|time|minutes)|study (?:progress|time)|how (?:much (?:did i study|have i studied)|many (?:study minutes|minutes did i study)))(?: (.+))?$/i.exec(text);
 if(!match)return null;
 if(!validProjectDate(today))return {kind:'clarify'};
 const range=({start,end}:{start:string;end:string}):StudyCreditRead=>({kind:'range',start,end});
 const day=(offset:number)=>new Date(Date.parse(today+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
 const suffix=(match[1]??'this week').toLowerCase().replace(/^(?:in|over|for|during) /,'').replace(/^the /,'');
 if(suffix==='today')return range({start:today,end:today});
 if(suffix==='yesterday')return range({start:day(-1),end:day(-1)});
 if(suffix==='this week')return range(studyWeekBounds(today)!);
 if(suffix==='last week'){return range(studyWeekBounds(day(-7))!);}
 const exact=/^on (\d{4}-\d{2}-\d{2})$/.exec(suffix)?.[1];
 if(exact&&validProjectDate(exact)&&exact<=today&&exact>=day(-29))return range({start:exact,end:exact});
 const count=/^(?:last|past) (7|14|30|seven|fourteen|thirty) days$/.exec(suffix)?.[1];
 if(count){const n=({seven:7,fourteen:14,thirty:30} as Record<string,number>)[count]??Number(count);return range({start:progressHistoryDays(today,n as ProgressWindow)[0],end:today});}
 // Preserve the existing exact named-syllabus question (e.g. "How much
 // have I studied for Networks?"). Only clearly calendar-shaped qualifiers
 // are claimed here when a period is unsupported.
 if(/^how much have i studied for /i.test(text)&&! /^(?:today|yesterday|tomorrow|(?:this|last|next|past|previous) (?:\d+|seven|fourteen|thirty|week|month|year)\b|on \d{4}-\d{2}-\d{2})/i.test(suffix))return null;
 return {kind:'clarify'};
}
type Row={title:string;credited:number;unchecked:number;planned:number;focus:number};
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
/** Read every saved card including completed and archived cards. A study
 * check is credited on its recorded completion date, not its planned date.
 * Pending archived work is not an active obligation. Timer notes are
 * displayed separately because they may describe the same checked study. */
export function studyCreditRecap(cards:readonly ProjectCard[],request:Extract<StudyCreditRead,{kind:'range'}>,today:string){
 const {start,end}=request;
 if(![start,end,today].every(validProjectDate)||start>end||start>today||
    !Number.isFinite(Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))||
    (Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000>29||
    new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 const rows:Row[]=[];
 for(const card of cards){
  const row:Row={title:card.title,credited:0,unchecked:0,planned:0,focus:0};
  const sessions=card.studyPlan?.sessions??[];
  if(new Set(sessions.map(s=>s.id)).size!==sessions.length||new Set(card.progress.map(p=>p.id)).size!==card.progress.length)return null;
  for(const session of sessions){
   const actual=session.completedOn??session.day;
   if(!validProjectDate(session.day)||!validProjectDate(actual)||!positive(session.minutes))return null;
   if(session.complete&&actual>=start&&actual<=end&&actual<=today)row.credited+=session.minutes;
   if(!session.complete&&!card.archived&&!card.completed&&session.day>=start&&session.day<=end){
    if(session.day<today)row.unchecked+=session.minutes;
    else row.planned+=session.minutes;
   }
  }
  for(const note of card.progress)if(note.focusLog){
   if(!validProjectDate(note.date)||!positive(note.focusLog.minutes))return null;
   if(note.date>=start&&note.date<=end&&note.date<=today)row.focus+=note.focusLog.minutes;
  }
  if(row.credited||row.unchecked||row.planned||row.focus)rows.push(row);
 }
 const totals=rows.reduce((sum,row)=>({credited:sum.credited+row.credited,unchecked:sum.unchecked+row.unchecked,planned:sum.planned+row.planned,focus:sum.focus+row.focus}),{credited:0,unchecked:0,planned:0,focus:0});
 return {rows:rows.sort((a,b)=>b.credited-a.credited||b.focus-a.focus||a.title.localeCompare(b.title)),...totals};
}

export function studyCreditReply(request:Extract<StudyCreditRead,{kind:'range'}>,recap:NonNullable<ReturnType<typeof studyCreditRecap>>,today:string):string{
 const end=request.end>today?today:request.end;
 const dates=formatProjectDate(request.start)+(request.start===end?'':' – '+formatProjectDate(end));
 if(!recap.rows.length)return dates+'\nNo study checks or timer minutes are saved for this period. That doesn’t mean you didn’t study.';
 const header=dates+'\n'+recap.credited+' min checked as studied';
 const timer=recap.focus?' · '+recap.focus+' min in saved focus timers (separate, not added)':'';
 const lines=recap.rows.filter(r=>r.credited>0).slice(0,3).map(r=>r.title+': '+r.credited+' min');
 const extra=recap.rows.filter(r=>r.credited>0).length-lines.length;
 const detail=lines.length?'\n'+lines.join('\n')+(extra?'\n+'+extra+' more '+(extra===1?'card':'cards')+' included in the total.':''):'';
 const planning=(recap.planned?'\n'+recap.planned+' min still planned'+(request.end>today?' through '+formatProjectDate(request.end):'')+'.':'')+(recap.unchecked?'\n'+recap.unchecked+' min of past planned blocks are unchecked.':'');
 return header+timer+'.'+detail+planning+'\nThese are records you saved on this device, not a measure of everything you did.';
}
