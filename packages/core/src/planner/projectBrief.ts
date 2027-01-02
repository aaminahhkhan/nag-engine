import {formatProjectDate,sortProjectCards,validProjectDate,projectDeadlineReviewCards,importantProjectCards,projectDeadlineState,type ProjectDeadlineState,type ProjectDeadlineReview,type ProjectCard} from './projects';
import {learningPathSummary,datedLearningTargets,learningChatIntent} from './learningPath';
import {savedRoadmapDates,type SavedRoadmapDate} from './learningTargetReview';
import {nextStudyForChat,studySessionClock,studyClockNeedsReview} from './studyWeek';
import {datedOverviewIntent} from './weeklyOverview';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {validLifeQuestTimezone} from './onboarding';
import {historyDays} from './previousDayRecovery';
import {projectDeadlineFocusRows,type DeadlineFocusMode} from './projectDeadlineFocus';

export type ProjectBriefDate={day:string;scope:'study'|'deadlines'|'both'};
export type ProjectBriefRequest={kind:'all'|'exam'|'project';title?:string;completed?:boolean;date?:ProjectBriefDate;range?:ProjectBriefRange;deadlineReview?:ProjectDeadlineReview;important?:true;relatedTasks?:true;deadlineOnly?:true;literalTitle?:string;deadlineFocus?:DeadlineFocusMode};
const normalized=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();

export type NamedDeadlineBriefIntent={kind:'review';request:ProjectBriefRequest}|{kind:'clarify'};
/** Explicit, natural named-date reads. A type marker is mandatory, so an
 * arbitrary event or person is not confused with a saved exam/project.
 * A spoken suffix may be part of the literal card title; exact alternative
 * matches are presented together, never silently preferred. */
export function namedDeadlineBriefIntent(text:string):NamedDeadlineBriefIntent|null{
 const message=text.trim().replace(/[.!?]+$/,'');
 const prefix=/^(?:please )?(?:when is |when(?:'s|’s) |how many days (?:are left )?(?:until|before) |what is (?:the )?deadline for |what(?:'s|’s) (?:the )?deadline for |(?:show|view) (?:me )?(?:the )?deadline for )(?:my |the )?/i.exec(message);
 if(!prefix)return null;
 const value=message.slice(prefix[0].length).trim().replace(/\s+due$/i,'');
 if(/^(?:exam|project|card)(?: deadline)?$/i.test(value))return {kind:'clarify'};
 const first=/^(exam|project|card)(?::\s*|\s+)(.+)$/i.exec(value);
 const last=/^(.+?)\s+(exam|project|card)(?: deadline)?$/i.exec(value);
 const token=first?.[1]??last?.[2];
 if(!token)return /^(?:exam|project|card)(?: deadline)?$/i.test(value)?{kind:'clarify'}:null;
 if(/[;\r\n]/.test(text))return {kind:'clarify'};
 const raw=(first?.[2]??last?.[1]??'').trim();
 const quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(raw);
 const title=(quoted?.[1]??quoted?.[2]??raw).trim();
 if(!title||title.length>100||/[“”"]/.test(title)||/^(?:exam|project|card)$/i.test(title)||
   (!quoted&&/\b(?:and then|plus|also|or)\b/i.test(title)))return {kind:'clarify'};
 const kind=token.toLowerCase()==='card'?'all':token.toLowerCase() as 'exam'|'project';
 const literalTitle=first||quoted?title:value.replace(/\s+deadline$/i,'').trim();
 return {kind:'review',request:{kind,title,deadlineOnly:true,...(literalTitle!==title?{literalTitle}:{})}};
}

/** Explicit read-only wording. Named cards require an exact saved name;
 * arbitrary advice, tasks, date edits and learning-path actions are not commands here. */
export function projectBriefIntent(text:string):ProjectBriefRequest|null{
 // Reserved factual roadmap command must not be interpreted as a project literally named Milestones.
 if(learningChatIntent(text)==='targets')return null;
 const message=text.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const linked=/^(?:please )?(?:(?:show|list|view) (?:me )?(?:my )?(?:related|linked) (?:Agenda )?tasks (?:for|on)|what (?:Agenda )?tasks are linked to) (?:my |the )?(exam|project|card) (.+)$/i.exec(message);
 if(linked){const title=linked[2].trim().replace(/^["“](.*)["”]$/,'$1').trim();if(!title||title.length>100||/[\n;]/.test(title))return null;return {kind:linked[1].toLowerCase()==='card'?'all':linked[1].toLowerCase() as 'exam'|'project',title,relatedTasks:true};}
 const important=/^(?:please )?(?:(?:show|list|view) (?:me )?(?:my |the )?|(?:which|what) (?:of my )?)(?:important|flagged) (exams|projects|cards)(?: do i have| are there)?$/i.exec(message);
 if(important)return {kind:important[1].toLowerCase()==='exams'?'exam':important[1].toLowerCase()==='projects'?'project':'all',important:true};
 const deadlineReview=projectDeadlineReviewIntent(message);
 if(deadlineReview)return deadlineReview;
 const list=/^(?:please )?(?:(?:show|list|view|open) (?:me )?(?:my |the )?|what )(?:(completed|active) )?(exams|projects|cards|deadlines)(?: do i have)?$/i.exec(message);
 if(list)return {kind:list[2].toLowerCase()==='exams'?'exam':list[2].toLowerCase()==='projects'?'project':'all',completed:list[1]?.toLowerCase()==='completed'};
 const named=/^(?:please )?(?:show (?:me )?|open |view |tell me about |what is (?:the |my )?next step for |what(?:'s|’s) (?:the |my )?next step for |what is (?:the )?deadline for |when is )(?:my |the )?(exam|project|card)(?::\s*|\s+)(.+)$/i.exec(message);
 if(!named)return null;
 const title=named[2].trim().replace(/^["“](.*)["”]$/,'$1').trim();
 if(!title||title.length>100||/[\n;]/.test(title))return null;
 return {kind:named[1].toLowerCase()==='card'?'all':named[1].toLowerCase() as 'exam'|'project',title};
}

/** Only bounded explicit read requests; no task status, dates or writes
 * are inferred from these phrases. */
export function projectDeadlineReviewIntent(text:string):ProjectBriefRequest|null{
 const message=normalized(text).replace(/[.!?]+$/,'');
 const matches=[
  {pattern:/^(?:please )?(?:(?:show|list|review|view) (?:me )?(?:my |the )?|(?:which|what) (?:of my )?)(overdue|past due|due today|due soon) (exams|projects|cards|deadlines)(?: do i have| are there)?$/,reverse:false},
  {pattern:/^(?:please )?(?:(?:show|list|review|view) (?:me )?(?:my |the )?|(?:which|what) (?:of my )?)(exams|projects|cards|deadlines) (?:are )?(overdue|past due|due today|due soon|without deadlines|without dates|needing a date review|needing attention)(?: do i have)?$/,reverse:true}
 ];
 for(const {pattern,reverse} of matches){
  const result=pattern.exec(message);if(!result)continue;
  const kind= result[reverse?1:2],qualifier=result[reverse?2:1];
  const deadlineReview:ProjectDeadlineReview=qualifier==='overdue'||qualifier==='past due'?'past':qualifier==='due today'?'today':qualifier==='due soon'?'soon':qualifier==='needing attention'?'attention':'undated';
  return {kind:kind==='exams'?'exam':kind==='projects'?'project':'all',deadlineReview};
 }
 return null;
}

export type DatedProjectBriefIntent={kind:'review';request:ProjectBriefRequest}|{kind:'history';day:string}|{kind:'clarify'}|{kind:'outside';day:string;studyHistory?:true};
/** Date-specific card reads: not a plan, not a full calendar, not AI.
 * Reuse the existing explicit calendar-date policy rather than guessing. */
export function datedProjectBriefIntent(text:string,today:string):DatedProjectBriefIntent|null{
 if(!validProjectDate(today))return null;
 const message=normalized(text).replace(/[.!?]+$/,'');
 const match=/^(?:please )?(?:(?:show|list|view|review) (?:me )?(?:my |the )?((?:study(?: sessions?)? and deadlines)|study(?: sessions?)?|(?:exam |project )?deadlines)|what ((?:study(?: sessions?)? and deadlines)|study(?: sessions?)?|(?:exam |project )?deadlines) do i have) (?:on |for )?(.+)$/.exec(message);
 if(!match)return null;
 const target=match[1]??match[2],phrase=match[3];
 const scope=target.includes('and deadlines')?'both':target.startsWith('study')?'study':'deadlines';
 // This is a selective saved-record read, not a retrospective scheduling
 // request. Yesterday and explicit past dates use the same 30 past profile
 // dates as Day history, with their actual present saved record status.
 if(scope==='study'&&phrase==='yesterday')return {kind:'history',day:historyDays(today)[0]};
 const date=datedOverviewIntent('Show my schedule on '+phrase,today);
 if(!date){
  // Do not intercept arbitrary subject questions or a bare general
  // overview; require an explicit date-shaped or on/for phrase.
  return /\s(?:on|for)\s/.test(message)?{kind:'clarify'}:null;
 }
 if(date.kind==='clarify')return {kind:'clarify'};
 if(scope==='study'&&date.day<today)return historyDays(today).includes(date.day)?{kind:'history',day:date.day}:{kind:'outside',day:date.day,studyHistory:true};
 if(!validReviewedTaskDate(date.day,today))return {kind:'outside',day:date.day};
 const kind=target.startsWith('exam ')?'exam':target.startsWith('project ')?'project':'all';
 return {kind:'review',request:{kind,date:{day:date.day,scope}}};
}

export type ProjectBriefDateItems={deadline:boolean;study:{id:string;topic:string;minutes:number;clock:string|null;clockNeedsReview:boolean;complete:boolean;linkedToAgenda:boolean}[]};
function dateItems(card:ProjectCard,query:ProjectBriefDate,timeZone:string):ProjectBriefDateItems{
 const deadline=query.scope!=='study'&&card.dueDate===query.day;
 const study=query.scope==='deadlines'?[]:(card.studyPlan?.sessions??[]).filter(session=>session.day===query.day).map(session=>{
  const needs=studyClockNeedsReview(session,timeZone);
  return {id:session.id,topic:session.topic||card.title,minutes:session.minutes,clock:needs?null:studySessionClock(session),clockNeedsReview:needs,complete:session.complete,linkedToAgenda:session.onAgenda===true};
 }).sort((a,b)=>(a.clock??'99:99').localeCompare(b.clock??'99:99')||a.id.localeCompare(b.id));
 return {deadline,study};
}

export type ProjectBriefRow={id:string;title:string;kind:'exam'|'project';complete:boolean;dueLabel:string;nextStep:string|null;progressCount:number;recentProgress:{date:string;note:string;recordedOn?:string}|null;study:string|null;learning:string|null;dateItems?:ProjectBriefDateItems;taskLinkCount?:number;deadlineState?:ProjectDeadlineState};
export function projectBrief(cards:readonly ProjectCard[],request:ProjectBriefRequest,today:string,timeZone:string):ProjectBriefRow[]{
 if(!validProjectDate(today)||request.date&&!validReviewedTaskDate(request.date.day,today))return [];
 if(request.deadlineFocus)return projectDeadlineFocusRows(cards,request.kind,today,timeZone)??[];
 if(request.deadlineOnly){
  if(!request.title||!validLifeQuestTimezone(timeZone))return [];
  const names=new Set([normalized(request.title),...(request.literalTitle?[normalized(request.literalTitle)]:[])]);
  const counts=new Map<string,number>();for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
  const matches=sortProjectCards(cards.filter(card=>!card.archived&&counts.get(card.id)===1&&
   (card.kind==='exam'||card.kind==='project')&&(request.kind==='all'||card.kind===request.kind)&&names.has(normalized(card.title))));
  return matches.map(card=>({id:card.id,title:card.title,kind:card.kind,complete:!!card.completed,
   dueLabel:!card.dueDate?'No deadline saved':validProjectDate(card.dueDate)?formatProjectDate(card.dueDate):'Date needs review',
   deadlineState:projectDeadlineState(card,today),nextStep:matches.length>1&&!card.completed?card.nextStep||null:null,
   progressCount:0,recentProgress:null,study:null,learning:null}));
 }
 const source=request.deadlineReview?projectDeadlineReviewCards(cards,today,request.deadlineReview):request.important?importantProjectCards(cards):cards;
 return sortProjectCards(source.filter(c=>!c.archived&&(request.kind==='all'||c.kind===request.kind)&&
   (request.title!==undefined?normalized(c.title)===normalized(request.title):!!c.completed===!!request.completed)&&
   (!request.date||(!c.completed&&(request.date.scope!=='study'&&c.dueDate===request.date.day||request.date.scope!=='deadlines'&&c.studyPlan?.sessions.some(s=>s.day===request.date!.day)))))).map(card=>{
  const dueLabel=!card.dueDate?'No deadline saved':!validProjectDate(card.dueDate)?'Date needs review':formatProjectDate(card.dueDate)+(card.completed?'':card.dueDate<today?' · Date passed':card.dueDate===today?' · Today':'');
  const latest=[...card.progress].filter(p=>validProjectDate(p.date)&&p.date<=today).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const recentProgress=latest?{date:formatProjectDate(latest.date),note:latest.note,...(latest.recordedOn?{recordedOn:formatProjectDate(latest.recordedOn)}:{})}:null;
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
  const nextTarget=datedLearningTargets([card],today)[0];
  const learning=card.kind==='project'&&path.total?path.complete.length+' of '+path.total+' learning steps checked'+(!card.completed&&path.ready.length?' · First ready: '+path.ready[0].title:!card.completed&&path.blocked.length?' · Waiting for prerequisites':'')+(nextTarget?' · '+nextTarget.step.title+' · '+nextTarget.label:''):null;
  return {id:card.id,title:card.title,kind:card.kind,complete:!!card.completed,dueLabel,nextStep:card.completed?null:card.nextStep||null,
   progressCount:card.progress.length,recentProgress,study,learning,...(request.relatedTasks||card.taskLinks?.length?{taskLinkCount:card.taskLinks?.length??0}:{}),...(request.date?{dateItems:dateItems(card,request.date,timeZone)}:{})};
 });
}


/** The spoken line uses only the same verified rows as the focused panel.
 * Ambiguous names never produce a guessed date or countdown. */
export function namedDeadlineReply(rows:readonly ProjectBriefRow[]):string{
 if(!rows.length)return 'I couldn’t find a card with that exact saved name.';
 if(rows.length>1)return 'I found more than one matching card. Pick the one you mean.';
 const row=rows[0],state=row.deadlineState;
 if(state?.kind==='upcoming')return 'You have '+state.days+' calendar '+(state.days===1?'day':'days')+' until your saved date, '+row.dueLabel+'.';
 if(state?.kind==='today')return 'Your saved date is today, '+row.dueLabel+'.';
 if(state?.kind==='past')return 'Your saved date was '+row.dueLabel+' ('+Math.abs(state.days)+' '+(state.days===-1?'day':'days')+' ago). I won’t assume you missed it.';
 if(state?.kind==='completed')return 'You’ve marked that card complete. Its saved date is '+row.dueLabel+'.';
 if(state?.kind==='none')return 'There isn’t a deadline saved on that card yet.';
 return 'That saved date needs review before I can count the days.';
}

export type ProjectHorizonPeriod='next30'|'thisMonth'|'nextMonth';
export type ProjectHorizonScope=ProjectBriefDate['scope']|'check-ins'|'all-dates'|'targets';
export type ProjectBriefRange={start:string;end:string;period:ProjectHorizonPeriod;scope:ProjectHorizonScope};
export type ProjectHorizonRequest={kind:ProjectBriefRequest['kind'];range:ProjectBriefRange};
export const projectHorizonRange=(today:string,period:ProjectHorizonPeriod)=>{
 if(!validProjectDate(today))return null;
 const start=new Date(today+'T00:00:00Z'),end=new Date(start);
 if(period==='next30')end.setUTCDate(end.getUTCDate()+29);
 else if(period==='thisMonth')end.setUTCMonth(end.getUTCMonth()+1,0);
 else if(period==='nextMonth'){start.setUTCMonth(start.getUTCMonth()+1,1);end.setUTCMonth(end.getUTCMonth()+2,0);}
 else return null;
 const from=start.toISOString().slice(0,10),through=end.toISOString().slice(0,10);
 return validProjectDate(from)&&validProjectDate(through)?{start:from,end:through}:null;
};
/** Explicit bounded read. "This month" means the remaining profile dates;
 * "next month" is the next calendar month, not an assumed 30-day offset. */
export function projectHorizonIntent(text:string,today:string):ProjectHorizonRequest|null{
 const message=normalized(text).replace(/[.!?]+$/,'');
 const targets='((?:study(?: sessions?)? and deadlines)|study(?: sessions?)?|(?:exam |project )?deadlines|(?:exam |project )?(?:x )?(?:check[ -]?ins|follow[ -]?ups)|(?:roadmap|learning) targets|project milestones|all card dates)';
 const match=new RegExp('^(?:please )?(?:(?:show|list|view|review) (?:me )?(?:my |the )?'+targets+'|what '+targets+' do i have) (?:(?:in|for|over) )?(?:the )?(next (?:30|thirty) days|this month|next month)$').exec(message);
 if(!match)return null;
 const target=match[1]??match[2],period:ProjectHorizonPeriod=match[3]==='this month'?'thisMonth':match[3]==='next month'?'nextMonth':'next30',range=projectHorizonRange(today,period);
 if(!range)return null;
 return {kind:target.startsWith('exam ')?'exam':target.startsWith('project ')?'project':'all',range:{...range,period,scope:target==='all card dates'?'all-dates':/^(?:roadmap|learning) targets$|^project milestones$/.test(target)?'targets':/check[ -]?ins|follow[ -]?ups/.test(target)?'check-ins':target.includes('and deadlines')?'both':target.startsWith('study')?'study':'deadlines'}};
}
export type ProjectHorizonEntry={cardId:string;cardTitle:string;cardKind:'exam'|'project';day:string;type:'deadline'}|
 {cardId:string;cardTitle:string;cardKind:'exam'|'project';day:string;type:'study';session:ProjectBriefDateItems['study'][number]}|
 {cardId:string;cardTitle:string;cardKind:'exam'|'project';day:string;type:'check-in';nextStep:string|null}|
 {cardId:string;cardTitle:string;cardKind:'project';day:string;type:'target';target:SavedRoadmapDate};
export type ProjectHorizon={days:{day:string;entries:ProjectHorizonEntry[]}[];deadlines:number;studySessions:number;uncheckedMinutes:number;checkedSessions:number;undatedCards:number;checkIns?:number;targets?:number};
export function projectHorizon(cards:readonly ProjectCard[],request:ProjectHorizonRequest,today:string,timeZone:string):ProjectHorizon|null{
 const {range}=request,expected=projectHorizonRange(today,range.period);
 if(!expected||!validLifeQuestTimezone(timeZone)||range.start!==expected.start||range.end!==expected.end||!['study','deadlines','both','check-ins','all-dates','targets'].includes(range.scope)||!['all','project','exam'].includes(request.kind))return null;
 const groups=new Map<string,ProjectHorizonEntry[]>();
 const within=(day:string)=>validProjectDate(day)&&day>=range.start&&day<=range.end;
 const append=(entry:ProjectHorizonEntry)=>{groups.set(entry.day,[...(groups.get(entry.day)??[]),entry]);};
 const includeDeadlines=['deadlines','both','all-dates'].includes(range.scope),includeStudy=['study','both','all-dates'].includes(range.scope),includeCheckIns=['check-ins','all-dates'].includes(range.scope);
 const includeTargets=['targets','all-dates'].includes(range.scope);
 const targetRows=includeTargets&&request.kind!=='exam'?savedRoadmapDates(cards,today,range.start,range.end):[];
 if(!targetRows)return null;
 const ids=new Map<string,number>();for(const card of cards)ids.set(card.id,(ids.get(card.id)??0)+1);
 let deadlines=0,studySessions=0,uncheckedMinutes=0,checkedSessions=0,undatedCards=0,checkIns=0;
 for(const target of targetRows)append({cardId:target.cardId,cardTitle:target.cardTitle,cardKind:'project',day:target.day,type:'target',target});
 for(const card of cards){
  if(!card.id||ids.get(card.id)!==1||card.archived||card.completed||request.kind!=='all'&&card.kind!==request.kind)continue;
  const base={cardId:card.id,cardTitle:card.title,cardKind:card.kind};
  if(includeDeadlines){
   if(!card.dueDate||!validProjectDate(card.dueDate))undatedCards++;
   else if(within(card.dueDate)){deadlines++;append({...base,day:card.dueDate,type:'deadline'});}
  }
  if(includeCheckIns&&card.checkInOn&&within(card.checkInOn)){
   checkIns++;append({...base,day:card.checkInOn,type:'check-in',nextStep:card.nextStep.trim()||null});
  }
  if(includeStudy)for(const session of card.studyPlan?.sessions??[]){
   if(!within(session.day))continue;
   studySessions++;if(session.complete)checkedSessions++;else uncheckedMinutes+=session.minutes;
   const needs=studyClockNeedsReview(session,timeZone);
   append({...base,day:session.day,type:'study',session:{id:session.id,topic:session.topic||card.title,minutes:session.minutes,clock:needs?null:studySessionClock(session),clockNeedsReview:needs,complete:session.complete,linkedToAgenda:session.onAgenda===true}});
  }
 }
 const clock=(entry:ProjectHorizonEntry)=>entry.type==='study'?entry.session.clock??'99:99':'00:00';
 const rank=(entry:ProjectHorizonEntry)=>entry.type==='deadline'?0:entry.type==='check-in'?1:entry.type==='target'?2:3;
 const days=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([day,entries])=>({day,entries:entries.sort((a,b)=>rank(a)-rank(b)||clock(a).localeCompare(clock(b))||a.cardTitle.localeCompare(b.cardTitle)||a.cardId.localeCompare(b.cardId)||(a.type==='study'&&b.type==='study'?a.session.id.localeCompare(b.session.id):a.type==='target'&&b.type==='target'?a.target.stepTitle.localeCompare(b.target.stepTitle)||a.target.stepId.localeCompare(b.target.stepId):0))}));
 return {days,deadlines,studySessions,uncheckedMinutes,checkedSessions,undatedCards,...(includeCheckIns?{checkIns}:{}),...(includeTargets?{targets:targetRows.length}:{})};
}
