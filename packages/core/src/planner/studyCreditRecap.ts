import {validProjectDate,formatProjectDate,type ProjectCard} from './projects';
import {studyWeekBounds} from './studyWeek';
import {validReportedStudyMinutes,validProgressNoteProvenance} from './projectProgress';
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
export type NamedStudyCreditRequest={kind:'named';title:string;cardKind?:ProjectCard['kind'];range:Extract<StudyCreditRead,{kind:'range'}>};
const studyPeriod='(?:today|yesterday|tomorrow|(?:this|last|next|previous) (?:week|month|year)|(?:(?:the )?(?:last|past|next|previous) (?:[0-9]+|seven|fourteen|thirty) days)|on [0-9]{4}-[0-9]{2}-[0-9]{2})';
const namedPeriodEnd=new RegExp('^(.+?) (?:in |over |during |for )?('+studyPeriod+')$','i');
const justPeriod=new RegExp('^(?:in |over |during |for )?'+studyPeriod+'$','i');
const nameKey=(value:string)=>value.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en');
/** Named plus explicit date period is a different question from an all-card
 * recap or the existing unqualified named syllabus question. Never silently
 * treat a missing/unmatched name as an all-card aggregate. */
export function namedStudyCreditRead(message:string,today:string):NamedStudyCreditRequest|{kind:'clarify'}|null{
 const text=message.trim().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const prefix=/^(?:(?:please )?(?:show|tell|review) (?:me )?(?:about )?(?:my |the )?(?:saved )?study (?:progress|time|minutes)|study (?:progress|time|minutes)|how (?:much (?:did i study|have i studied)|many (?:study minutes|minutes did i study))) (?:for|on) (.+)$/i.exec(text);
 if(!prefix||justPeriod.test(prefix[1]))return null;
 const tail=namedPeriodEnd.exec(prefix[1]);if(!tail)return null;
 let title=tail[1].trim();
 const kindMatch=/^(?:(?:my )?(exam|project)\s*:\s*|my (exam|project)\s+)(.+)$/i.exec(title);
 const cardKind=(kindMatch?.[1]??kindMatch?.[2])?.toLowerCase() as ProjectCard['kind']|undefined;
 if(kindMatch)title=kindMatch[3].trim(); // Preserve literal titles starting with 'My'.
 if((title.startsWith('"')&&title.endsWith('"'))||(title.startsWith('“')&&title.endsWith('”'))||(title.startsWith("'")&&title.endsWith("'")))title=title.slice(1,-1).trim();
 if(!title||title.length>120||/[\u0000-\u001f]/u.test(title))return {kind:'clarify'};
 const range=studyCreditRead('Study progress '+tail[2],today);
 if(!range||range.kind!=='range')return {kind:'clarify'};
 return {kind:'named',title,...(cardKind?{cardKind}:{}),range};
}
export function namedStudyCreditCandidates(cards:readonly ProjectCard[],request:NamedStudyCreditRequest):ProjectCard[]|null{
 if(new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 return cards.filter(c=>(!request.cardKind||c.kind===request.cardKind)&&nameKey(c.title)===nameKey(request.title));
}
type Row={title:string;credited:number;unchecked:number;planned:number;focus:number;reported:number};
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
/** Read every saved card including completed and archived cards. A study
 * check is credited on its recorded completion date, not its planned date.
 * Pending archived work is not an active obligation. Timer notes are
 * displayed separately because they may describe the same checked study. */
function calculateStudyCredit(cards:readonly ProjectCard[],request:Extract<StudyCreditRead,{kind:'range'}>,today:string,allowFutureDay=false){
 const {start,end}=request;
 if(![start,end,today].every(validProjectDate)||start>end||!allowFutureDay&&start>today||
    !Number.isFinite(Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))||
    (Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000>29||
    new Set(cards.map(c=>c.id)).size!==cards.length)return null;
 const rows:Row[]=[];
 for(const card of cards){
  const row:Row={title:card.title,credited:0,unchecked:0,planned:0,focus:0,reported:0};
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
  for(const note of card.progress){
   if(note.focusLog){
    if(!validProjectDate(note.date)||!positive(note.focusLog.minutes))return null;
    if(note.date>=start&&note.date<=end&&note.date<=today)row.focus+=note.focusLog.minutes;
   }
   if(note.reportedStudyMinutes!==undefined){
    if(!validProjectDate(note.date)||!validReportedStudyMinutes(note.reportedStudyMinutes)||!validProgressNoteProvenance(note))return null;
    if(note.date>=start&&note.date<=end&&(note.recordedOn??note.date)<=today)row.reported+=note.reportedStudyMinutes;
   }
  }
  if(row.credited||row.unchecked||row.planned||row.focus||row.reported)rows.push(row);
 }
 const totals=rows.reduce((sum,row)=>({credited:sum.credited+row.credited,unchecked:sum.unchecked+row.unchecked,planned:sum.planned+row.planned,focus:sum.focus+row.focus,reported:sum.reported+row.reported}),{credited:0,unchecked:0,planned:0,focus:0,reported:0});
 return {rows:rows.sort((a,b)=>b.credited-a.credited||b.focus-a.focus||b.reported-a.reported||a.title.localeCompare(b.title)),...totals};
}

export function studyCreditRecap(cards:readonly ProjectCard[],request:Extract<StudyCreditRead,{kind:'range'}>,today:string){
 return calculateStudyCredit(cards,request,today);
}
/** Every displayed date uses the same credit logic as the aggregate.
 * Future day rows are possible only inside an accepted current-week range;
 * they show saved pending plans, never future completed credit. */
export function namedStudyCreditDetail(card:ProjectCard,request:NamedStudyCreditRequest,today:string){
 if(!namedStudyCreditCandidates([card],request)?.length)return null;
 const totals=studyCreditRecap([card],request.range,today);if(!totals)return null;
 const days:Array<{date:string;credited:number;focus:number;unchecked:number;planned:number;legacy:number;reported:number}>=[];
 const legacyByDay=new Map<string,number>();
 for(const session of card.studyPlan?.sessions??[])if(session.complete&&!session.completedOn&&session.day>=request.range.start&&session.day<=request.range.end&&session.day<=today)legacyByDay.set(session.day,(legacyByDay.get(session.day)??0)+session.minutes);
 const start=Date.parse(request.range.start+'T00:00:00Z'),end=Date.parse(request.range.end+'T00:00:00Z');
 for(let at=start;at<=end;at+=86400000){
  const date=new Date(at).toISOString().slice(0,10);
  const value=calculateStudyCredit([card],{kind:'range',start:date,end:date},today,true);if(!value)return null;
  if(value.credited||value.focus||value.unchecked||value.planned||value.reported)days.push({date,credited:value.credited,focus:value.focus,unchecked:value.unchecked,planned:value.planned,reported:value.reported,legacy:legacyByDay.get(date)??0});
 }
 if((['credited','focus','unchecked','planned','reported'] as const).some(key=>days.reduce((sum,row)=>sum+row[key],0)!==totals[key]))return null;
 return {credited:totals.credited,focus:totals.focus,unchecked:totals.unchecked,planned:totals.planned,reported:totals.reported,legacy:days.reduce((sum,row)=>sum+row.legacy,0),days,noRecordDates:Math.round((end-start)/86400000)+1-days.length};
}

/** Exact saved session-to-chapter links, not topic-name matching. Focus
 * timers remain card-level evidence: a timer may describe a checked block. */
export function namedStudyChapterBreakdown(card:ProjectCard,request:NamedStudyCreditRequest,today:string){
 const detail=namedStudyCreditDetail(card,request,today);if(!detail)return null;
 const chapters=new Map<string,NonNullable<ProjectCard['chapters']>[number]|null>();
 for(const chapter of card.chapters??[])chapters.set(chapter.id,chapters.has(chapter.id)?null:chapter);
 const rows=new Map<string,{key:string;chapterId?:string;label:string;credited:number;planned:number;unchecked:number}>();
 for(const session of card.studyPlan?.sessions??[]){
  const date=session.complete?(session.completedOn??session.day):session.day;
  if(date<request.range.start||date>request.range.end||session.complete&&date>today||!session.complete&&(card.archived||card.completed))continue;
  const chapter=session.chapterId?chapters.get(session.chapterId):null;
  const key=chapter?'chapter:'+chapter.id:session.chapterId?'missing':'unlinked';
  const row=rows.get(key)??{key,...(chapter?{chapterId:chapter.id}:{}),label:chapter?chapter.subject+' · '+chapter.title:session.chapterId?'Chapter link unavailable':'Not linked to a chapter',credited:0,planned:0,unchecked:0};
  row[session.complete?'credited':date<today?'unchecked':'planned']+=session.minutes;rows.set(key,row);
 }
 const result=[...rows.values()].sort((a,b)=>Number(!a.chapterId)-Number(!b.chapterId)||a.label.localeCompare(b.label)||a.key.localeCompare(b.key));
 if((['credited','planned','unchecked'] as const).some(key=>result.reduce((sum,row)=>sum+row[key],0)!==detail[key]))return null;
 return result;
}

export function studyCreditReply(request:Extract<StudyCreditRead,{kind:'range'}>,recap:NonNullable<ReturnType<typeof studyCreditRecap>>,today:string):string{
 const end=request.end>today?today:request.end;
 const dates=formatProjectDate(request.start)+(request.start===end?'':' – '+formatProjectDate(end));
 if(!recap.rows.length)return dates+'\nNo study checks or timer minutes are saved for this period. That doesn’t mean you didn’t study.';
 const header=dates+'\n'+recap.credited+' min checked as studied';
 const timer=recap.focus?' · '+recap.focus+' min in saved focus timers (separate, not added)':'';
 const reported=recap.reported?' · '+recap.reported+' min self-reported study (separate, not added)':'';
 const lines=recap.rows.filter(r=>r.credited>0).slice(0,3).map(r=>r.title+': '+r.credited+' min');
 const extra=recap.rows.filter(r=>r.credited>0).length-lines.length;
 const detail=lines.length?'\n'+lines.join('\n')+(extra?'\n+'+extra+' more '+(extra===1?'card':'cards')+' included in the total.':''):'';
 const planning=(recap.planned?'\n'+recap.planned+' min still planned'+(request.end>today?' through '+formatProjectDate(request.end):'')+'.':'')+(recap.unchecked?'\n'+recap.unchecked+' min of past planned blocks are unchecked.':'');
 return header+timer+reported+'.'+detail+planning+'\nThese are records you saved on this device, not a measure of everything you did.';
}
