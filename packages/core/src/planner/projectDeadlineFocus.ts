import {formatProjectDate,projectDeadlineState,validProjectDate,type ProjectCard,type ProjectDeadlineState} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import type {ProjectBriefRequest,ProjectBriefRow} from './projectBrief';

export type DeadlineFocusMode='next'|'priority';
export type DeadlineFocusTab='next'|'review'|'important';
export type DeadlineFocusRow=ProjectBriefRow&{deadlineState:ProjectDeadlineState;important:boolean;dueDate:string};

/** Only explicit, read-only questions about the saved card library. The
 * unqualified "what should I do?" must continue to use the actual day plan.
 * A quoted or longer named card still belongs to the exact named-date path. */
export function projectDeadlineFocusIntent(text:string):ProjectBriefRequest|null{
 const q=text.trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 if(/[;\r\n]/.test(text))return null;
 const next=/^(?:please )?(?:when(?: is|'s)|what(?: is|'s)|how many (?:calendar )?days (?:are left )?(?:until|before)|how long until|show(?: me)?|what(?:'s| is) left until) (?:my |the )?next (exam|project|deadline|card)(?: due)?$/i.exec(q);
 const priority=/^(?:please )?(?:(?:which|what) (?:of my |my )?(exam|exams|project|projects|card|cards|deadline|deadlines) should i (?:focus on first|work on first|prioriti[sz]e(?: first)?)|(?:compare|review) (?:my |the )?(exam|exams|project|projects|card|cards|deadline|deadlines) priorities)$/i.exec(q);
 const target=(next?.[1]??priority?.[1]??priority?.[2])?.toLowerCase();
 if(!target)return null;
 return {kind:target.startsWith('exam')?'exam':target.startsWith('project')?'project':'all',deadlineOnly:true,deadlineFocus:next?'next':'priority'};
}

/** A complete, scoped local-card read, with duplicate identities refused
 * rather than silently dropped. Dates without valid values are reviewed
 * separately, and completed/archived cards aren't upcoming obligations. */
export function projectDeadlineFocusRows(cards:readonly ProjectCard[],scope:ProjectBriefRequest['kind'],today:string,zone:string):DeadlineFocusRow[]|null{
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone)||!['all','exam','project'].includes(scope))return null;
 const counts=new Map<string,number>();
 for(const card of cards){if(!card||typeof card.id!=='string'||!card.id)return null;counts.set(card.id,(counts.get(card.id)??0)+1);}
 const relevant=cards.filter(card=>!card.archived&&!card.completed&&(scope==='all'||card.kind===scope));
 if(relevant.some(card=>counts.get(card.id)!==1||!['exam','project'].includes(card.kind)||typeof card.title!=='string'||!card.title.trim()||typeof card.dueDate!=='string'||typeof card.nextStep!=='string'||card.important!==undefined&&typeof card.important!=='boolean'))return null;
 return relevant.map((card):DeadlineFocusRow=>({
  id:card.id,title:card.title,kind:card.kind,complete:false,important:card.important===true,dueDate:card.dueDate,
  dueLabel:!card.dueDate?'No deadline saved':validProjectDate(card.dueDate)?formatProjectDate(card.dueDate):'Date needs review',
  deadlineState:projectDeadlineState(card,today),nextStep:card.nextStep||null,progressCount:0,recentProgress:null,study:null,learning:null
 })).sort((a,b)=>{
  const ad=validProjectDate(a.dueDate)?a.dueDate:'9999-99-99',bd=validProjectDate(b.dueDate)?b.dueDate:'9999-99-99';
  return ad.localeCompare(bd)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id);
 });
}

export function deadlineFocusSections(rows:readonly DeadlineFocusRow[]){
 const upcoming=rows.filter(row=>row.deadlineState.kind==='today'||row.deadlineState.kind==='upcoming');
 const next=upcoming.filter(row=>row.dueDate===upcoming[0]?.dueDate);
 const review=rows.filter(row=>row.deadlineState.kind==='past'||row.deadlineState.kind==='none'||row.deadlineState.kind==='review');
 const important=rows.filter(row=>row.important);
 return {next,review,important};
}
export const deadlineFocusNoun=(kind:ProjectBriefRequest['kind'])=>kind==='exam'?'exam':kind==='project'?'project':'card';
export function deadlineFocusHeading(request:ProjectBriefRequest):string{
 const noun=deadlineFocusNoun(request.kind);
 return request.deadlineFocus==='priority'?(noun==='exam'?'Exam':noun==='project'?'Project':'Card')+' priorities':'Next saved '+(noun==='card'?'deadline':noun);
}
export function deadlineFocusReply(rows:readonly DeadlineFocusRow[],request:ProjectBriefRequest):string{
 const {next,review,important}=deadlineFocusSections(rows),noun=deadlineFocusNoun(request.kind);
 if(!next.length){
  return 'No upcoming '+(noun==='card'?'card':noun)+' dates are saved. '+(review.length||important.length?'There are other saved cards you can review below. ':'')+'I won’t guess what needs doing.';
 }
 const one=next[0],state=one.deadlineState,when=state.kind==='today'?'today':state.kind==='upcoming'?state.days+' calendar '+(state.days===1?'day':'days')+' away':'';
 const line=next.length===1?'The next saved date is '+one.dueLabel+' ('+when+').':next.length+' '+noun+'s share '+one.dueLabel+' ('+when+').';
 return line+(request.deadlineFocus==='priority'?' Let’s compare the saved dates and your own important flags, not guess your readiness.':next.length>1?' I won’t pick one of those without a reason.':' You can open the exact card below.');
}
