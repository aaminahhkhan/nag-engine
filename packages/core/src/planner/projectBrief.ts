import {formatProjectDate,sortProjectCards,validProjectDate,type ProjectCard} from './projects';
import {learningPathSummary} from './learningPath';
import {nextStudyForChat,studySessionClock,studyClockNeedsReview} from './studyWeek';
import {datedOverviewIntent} from './weeklyOverview';
import {validReviewedTaskDate} from './reviewedTaskCreation';

export type ProjectBriefDate={day:string;scope:'study'|'deadlines'|'both'};
export type ProjectBriefRequest={kind:'all'|'exam'|'project';title?:string;completed?:boolean;date?:ProjectBriefDate};
const normalized=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();
/** Explicit read-only wording. Named cards require an exact saved name;
 * arbitrary advice, tasks, date edits and learning-path actions are not commands here. */
export function projectBriefIntent(text:string):ProjectBriefRequest|null{
 const message=text.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const list=/^(?:please )?(?:(?:show|list|view|open) (?:me )?(?:my |the )?|what )(?:(completed|active) )?(exams|projects|cards|deadlines)(?: do i have)?$/i.exec(message);
 if(list)return {kind:list[2].toLowerCase()==='exams'?'exam':list[2].toLowerCase()==='projects'?'project':'all',completed:list[1]?.toLowerCase()==='completed'};
 const named=/^(?:please )?(?:show (?:me )?|open |view |tell me about |what is (?:the |my )?next step for |what(?:'s|’s) (?:the |my )?next step for |what is (?:the )?deadline for |when is )(?:my |the )?(exam|project|card)(?::\s*|\s+)(.+)$/i.exec(message);
 if(!named)return null;
 const title=named[2].trim().replace(/^["“](.*)["”]$/,'$1').trim();
 if(!title||title.length>100||/[\n;]/.test(title))return null;
 return {kind:named[1].toLowerCase()==='card'?'all':named[1].toLowerCase() as 'exam'|'project',title};
}

export type DatedProjectBriefIntent={kind:'review';request:ProjectBriefRequest}|{kind:'clarify'}|{kind:'outside';day:string};
/** Date-specific card reads: not a plan, not a full calendar, not AI.
 * Reuse the existing explicit calendar-date policy rather than guessing. */
export function datedProjectBriefIntent(text:string,today:string):DatedProjectBriefIntent|null{
 if(!validProjectDate(today))return null;
 const message=normalized(text).replace(/[.!?]+$/,'');
 const match=/^(?:please )?(?:(?:show|list|view|review) (?:me )?(?:my |the )?((?:study(?: sessions?)? and deadlines)|study(?: sessions?)?|(?:exam |project )?deadlines)|what ((?:study(?: sessions?)? and deadlines)|study(?: sessions?)?|(?:exam |project )?deadlines) do i have) (?:on |for )?(.+)$/.exec(message);
 if(!match)return null;
 const target=match[1]??match[2],phrase=match[3];
 const date=datedOverviewIntent('Show my schedule on '+phrase,today);
 if(!date){
  // Do not intercept arbitrary subject questions or a bare general
  // overview; require an explicit date-shaped or on/for phrase.
  return /\s(?:on|for)\s/.test(message)?{kind:'clarify'}:null;
 }
 if(date.kind==='clarify')return {kind:'clarify'};
 if(!validReviewedTaskDate(date.day,today))return {kind:'outside',day:date.day};
 const scope=target.includes('and deadlines')?'both':target.startsWith('study')?'study':'deadlines';
 const kind=target.startsWith('exam ')?'exam':target.startsWith('project ')?'project':'all';
 return {kind:'review',request:{kind,date:{day:date.day,scope}}};
}

export type ProjectBriefDateItems={deadline:boolean;study:{id:string;topic:string;minutes:number;clock:string|null;clockNeedsReview:boolean;complete:boolean}[]};
function dateItems(card:ProjectCard,query:ProjectBriefDate,timeZone:string):ProjectBriefDateItems{
 const deadline=query.scope!=='study'&&card.dueDate===query.day;
 const study=query.scope==='deadlines'?[]:(card.studyPlan?.sessions??[]).filter(session=>session.day===query.day).map(session=>{
  const needs=studyClockNeedsReview(session,timeZone);
  return {id:session.id,topic:session.topic||card.title,minutes:session.minutes,clock:needs?null:studySessionClock(session),clockNeedsReview:needs,complete:session.complete};
 }).sort((a,b)=>(a.clock??'99:99').localeCompare(b.clock??'99:99')||a.id.localeCompare(b.id));
 return {deadline,study};
}

export type ProjectBriefRow={id:string;title:string;kind:'exam'|'project';complete:boolean;dueLabel:string;nextStep:string|null;progressCount:number;recentProgress:{date:string;note:string}|null;study:string|null;learning:string|null;dateItems?:ProjectBriefDateItems};
export function projectBrief(cards:readonly ProjectCard[],request:ProjectBriefRequest,today:string,timeZone:string):ProjectBriefRow[]{
 if(!validProjectDate(today)||request.date&&!validReviewedTaskDate(request.date.day,today))return [];
 return sortProjectCards(cards.filter(c=>(request.kind==='all'||c.kind===request.kind)&&
   (request.title!==undefined?normalized(c.title)===normalized(request.title):!!c.completed===!!request.completed)&&
   (!request.date||(!c.completed&&(request.date.scope!=='study'&&c.dueDate===request.date.day||request.date.scope!=='deadlines'&&c.studyPlan?.sessions.some(s=>s.day===request.date!.day)))))).map(card=>{
  const dueLabel=!card.dueDate?'No deadline saved':!validProjectDate(card.dueDate)?'Date needs review':formatProjectDate(card.dueDate)+(card.completed?'':card.dueDate<today?' · Date passed':card.dueDate===today?' · Today':'');
  const latest=[...card.progress].filter(p=>validProjectDate(p.date)&&p.date<=today).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const recentProgress=latest?{date:formatProjectDate(latest.date),note:latest.note}:null;
  const next=nextStudyForChat([card],today);
  const chapters=card.chapters??[],reviewed=chapters.filter(c=>c.status==='reviewed').length;
  const sessions=card.studyPlan?.sessions??[],doneMinutes=sessions.filter(s=>s.complete&&(s.completedOn??s.day)<=today).reduce((sum,s)=>sum+s.minutes,0);
  const study=card.kind==='exam'?[
   chapters.length?reviewed+' of '+chapters.length+' chapters marked reviewed':'No chapters saved',
   sessions.length?doneMinutes+' min recorded complete':'No study sessions saved',
   next.next?'Next saved session: '+formatProjectDate(next.next.session.day)+(studyClockNeedsReview(next.next.session,timeZone)?' · Clock needs review':studySessionClock(next.next.session)?' at '+studySessionClock(next.next.session):' · No clock')+' · '+next.next.session.minutes+' min':null,
   next.missed?next.missed+' past unchecked study '+(next.missed===1?'session':'sessions'):null
  ].filter(Boolean).join(' · '):null;
  const path=learningPathSummary(card.learningPath??[]);
  const learning=card.kind==='project'&&path.total?path.complete.length+' of '+path.total+' learning steps checked'+(!card.completed&&path.ready.length?' · First ready: '+path.ready[0].title:!card.completed&&path.blocked.length?' · Waiting for prerequisites':''):null;
  return {id:card.id,title:card.title,kind:card.kind,complete:!!card.completed,dueLabel,nextStep:card.completed?null:card.nextStep||null,
   progressCount:card.progress.length,recentProgress,study,learning,...(request.date?{dateItems:dateItems(card,request.date,timeZone)}:{})};
 });
}
