import {studySessionsAfterDeadline,validProjectDate,type ProjectCard} from './projects';

export type DeadlineMoveDay={day:string;existingMinutes:number;movingMinutes:number;existingCount:number;movingCount:number;examDay:boolean;otherDeadlines:{id:string;title:string;kind:'exam'|'project'}[]};
export type DeadlineMoveLoad={days:DeadlineMoveDay[];fingerprint:string};

/** A date-only, read-only projection of saved study cards. Not a free-time
 * calculation: no Agenda tasks, protected windows, reminders or availability
 * are inferred. The compare token includes all relevant saved participants,
 * not just totals, so a changed destination requires a new review. */
export function deadlineMoveLoad(cards:readonly ProjectCard[],original:ProjectCard,next:ProjectCard):DeadlineMoveLoad|null{
 if(original.id!==next.id||original.kind!=='exam'||next.kind!=='exam'||!validProjectDate(next.dueDate)||new Set(cards.map(c=>c.id)).size!==cards.length||JSON.stringify(cards.find(c=>c.id===original.id))!==JSON.stringify(original))return null;
 const moved=studySessionsAfterDeadline(original,next.dueDate);
 if(!moved.length||!next.studyPlan)return null;
 const ids=new Set(moved.map(s=>s.id));
 if(ids.size!==moved.length)return null;
 const moving=next.studyPlan.sessions.filter(s=>ids.has(s.id));
 if(moving.length!==moved.length||new Set(moving.map(s=>s.id)).size!==moving.length||moving.some(s=>s.complete||!validProjectDate(s.day)||s.day>next.dueDate||!Number.isSafeInteger(s.minutes)||s.minutes<1))return null;
 const dates=[...new Set([next.dueDate,...moving.map(s=>s.day)])].sort();
 const active=cards.filter(card=>!card.archived&&!card.completed).sort((a,b)=>a.id.localeCompare(b.id));
 const participants=dates.map(day=>{
   const existing=active.flatMap(card=>card.kind==='exam'?(card.studyPlan?.sessions??[])
     .filter(s=>s.day===day&&!s.complete&&!(card.id===original.id&&ids.has(s.id)))
     .map(session=>({cardId:card.id,title:card.title,session})).sort((a,b)=>a.session.id.localeCompare(b.session.id)):[]);
   const arrivals=moving.filter(s=>s.day===day).sort((a,b)=>a.id.localeCompare(b.id));
   const otherDeadlines=active.filter(c=>c.id!==original.id&&c.dueDate===day).map(({id,title,kind})=>({id,title,kind}));
   return {day,existing,arrivals,otherDeadlines};
 });
 if(participants.some(p=>p.existing.some(x=>!Number.isSafeInteger(x.session.minutes)||x.session.minutes<1)))return null;
 const days=participants.map(p=>({day:p.day,existingMinutes:p.existing.reduce((n,x)=>n+x.session.minutes,0),movingMinutes:p.arrivals.reduce((n,s)=>n+s.minutes,0),existingCount:p.existing.length,movingCount:p.arrivals.length,examDay:p.day===next.dueDate,otherDeadlines:p.otherDeadlines}));
 if(days.some(d=>!Number.isSafeInteger(d.existingMinutes+d.movingMinutes)))return null;
 return {days,fingerprint:JSON.stringify(participants)};
}
